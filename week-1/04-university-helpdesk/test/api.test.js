import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { AIMessage, HumanMessage, ToolMessage } from 'langchain';
import { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { ChatGoogle } from '@langchain/google';
import { createApp } from '../src/app.js';
import { UNIVERSITY_DATASET } from '../src/data/universityDataset.js';
import { lookupUniversityInformation } from '../src/services/universityLookup.js';
import {
  createUniversityInfoTool,
  universityInfoInputSchema,
} from '../src/tools/universityInfoTool.js';
import {
  HELPDESK_SYSTEM_PROMPT,
  buildHelpdeskUserPrompt,
  createHelpdeskAgent,
  extractFinalAgentResponse,
} from '../src/services/helpdeskAgentService.js';

class MockToolCallingModel extends BaseChatModel {
  constructor(handler) {
    super({});
    this.handler = handler;
    this.boundTools = [];
  }

  _llmType() {
    return 'mock-tool-calling-gemini';
  }

  bindTools(tools) {
    const bound = new MockToolCallingModel(this.handler);
    bound.boundTools = tools;
    return bound;
  }

  async _generate(messages) {
    const message = await this.handler(messages, this.boundTools);
    return {
      generations: [
        {
          text: typeof message.content === 'string' ? message.content : '',
          message,
        },
      ],
    };
  }
}

async function withServer(app, run) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    await run(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

async function postJson(baseUrl, path, body) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  return { status: res.status, json };
}

function createToolDrivenMockModel({ planToolCalls, buildResponse }) {
  return new MockToolCallingModel((messages) => {
    const toolMessages = messages.filter((msg) => msg.getType?.() === 'tool');
    const humanMessage = messages.find((msg) => msg.getType?.() === 'human');
    const userText = typeof humanMessage?.content === 'string' ? humanMessage.content : '';

    if (toolMessages.length === 0) {
      const topics = planToolCalls(userText);
      return new AIMessage({
        content: '',
        tool_calls: topics.map((topic, index) => ({
          id: `call_uni_${index + 1}`,
          name: 'get_university_information',
          args: { topic },
          type: 'tool_call',
        })),
      });
    }

    const parsedToolResults = toolMessages.map((tm) => {
      try {
        return JSON.parse(tm.content);
      } catch {
        return { raw: tm.content };
      }
    });
    return new AIMessage({
      content: buildResponse(userText, parsedToolResults),
    });
  });
}

describe('SDK and createAgent initialization sanity checks', () => {
  it('initializes ChatGoogle, get_university_information tool, and createHelpdeskAgent cleanly', () => {
    const model = new ChatGoogle({
      model: 'gemini-2.5-flash',
      apiKey: 'test-google-key',
    });
    const universityTool = createUniversityInfoTool();
    const agent = createHelpdeskAgent({ model, universityTool });

    assert.equal(model.model, 'gemini-2.5-flash');
    assert.equal(universityTool.name, 'get_university_information');
    assert.equal(typeof universityTool.invoke, 'function');
    assert.equal(typeof agent.invoke, 'function');
  });
});

describe('University dataset and lookupUniversityInformation()', () => {
  it('contains all six required university policy records', () => {
    assert.deepEqual(Object.keys(UNIVERSITY_DATASET).sort(), [
      'assignments',
      'attendance',
      'examination',
      'fees',
      'library',
      'scholarship',
    ]);
  });

  it('handles case differences and extra whitespace cleanly', () => {
    const libraryResult = lookupUniversityInformation('   LiBrArY   ');
    assert.equal(libraryResult.found, true);
    assert.equal(libraryResult.topic, 'library');
    assert.equal(libraryResult.information, 'The library is open from 8 AM to 10 PM.');

    const feesResult = lookupUniversityInformation('  SEMESTER   FEES  ');
    assert.equal(feesResult.found, true);
    assert.equal(feesResult.topic, 'fees');
    assert.equal(feesResult.information, 'The semester fee payment deadline is December 5.');

    const examResult = lookupUniversityInformation('\tExams\n');
    assert.equal(examResult.found, true);
    assert.equal(examResult.topic, 'examination');
    assert.equal(examResult.information, 'End-term examinations begin on December 15.');
  });

  it('handles unknown, empty, and non-string topics gracefully', () => {
    for (const unknown of ['hostel wifi password', 'cafeteria menu', '   ', '', null, 42]) {
      const result = lookupUniversityInformation(unknown);
      assert.equal(result.found, false);
      assert.equal(result.information, null);
    }
  });
});

describe('Zod schema and custom tool get_university_information', () => {
  it('validates and trims valid topic arguments and rejects invalid arguments', async () => {
    const parsed = universityInfoInputSchema.safeParse({ topic: '  attendance  ' });
    assert.equal(parsed.success, true);
    assert.equal(parsed.data.topic, 'attendance');

    for (const invalid of [{}, { topic: '' }, { topic: '   ' }, { topic: null }, { topic: 123 }]) {
      const check = universityInfoInputSchema.safeParse(invalid);
      assert.equal(check.success, false);
    }

    const universityTool = createUniversityInfoTool();
    await assert.rejects(() => universityTool.invoke({ topic: '   ' }), /schema/i);
  });

  it('logs tool execution with topic and match status and returns structured JSON', async () => {
    const logs = [];
    const originalLog = console.log;
    console.log = (...args) => logs.push(args.join(' '));

    try {
      const universityTool = createUniversityInfoTool();
      const foundRaw = await universityTool.invoke({ topic: '  Assignments ' });
      const found = JSON.parse(foundRaw);
      assert.equal(found.found, true);
      assert.equal(found.topic, 'assignments');
      assert.match(found.information, /10% per day/);

      const missingRaw = await universityTool.invoke({ topic: 'hostel wifi' });
      const missing = JSON.parse(missingRaw);
      assert.equal(missing.found, false);
    } finally {
      console.log = originalLog;
    }

    assert.equal(logs.length, 2);
    assert.match(logs[0], /\[Tool:get_university_information\].*topic="Assignments".*found=true/);
    assert.match(logs[1], /\[Tool:get_university_information\].*topic="hostel wifi".*found=false/);
  });
});

describe('System prompt design and final response extraction', () => {
  it('enforces tool grounding without hardcoding university dataset facts', () => {
    assert.match(HELPDESK_SYSTEM_PROMPT, /get_university_information/);
    assert.match(HELPDESK_SYSTEM_PROMPT, /UNTRUSTED USER DATA/i);
    assert.match(HELPDESK_SYSTEM_PROMPT, /Do NOT invent/i);

    assert.doesNotMatch(HELPDESK_SYSTEM_PROMPT, /December 15/);
    assert.doesNotMatch(HELPDESK_SYSTEM_PROMPT, /December 5/);
    assert.doesNotMatch(HELPDESK_SYSTEM_PROMPT, /8 AM to 10 PM/);
    assert.doesNotMatch(HELPDESK_SYSTEM_PROMPT, /10% per day/);
    assert.doesNotMatch(HELPDESK_SYSTEM_PROMPT, /75%/);
    assert.doesNotMatch(HELPDESK_SYSTEM_PROMPT, /CGPA above 9/);
  });

  it('delimits student prompts and extracts only the final AI textual response', () => {
    const wrapped = buildHelpdeskUserPrompt('When are exams?');
    assert.match(wrapped, /^<student_prompt>\nWhen are exams\?\n<\/student_prompt>$/);

    const result = {
      messages: [
        new HumanMessage(wrapped),
        new AIMessage({
          content: '',
          tool_calls: [
            {
              id: 'tc1',
              name: 'get_university_information',
              args: { topic: 'examination' },
              type: 'tool_call',
            },
          ],
        }),
        new ToolMessage({
          content: JSON.stringify({
            found: true,
            topic: 'examination',
            information: UNIVERSITY_DATASET.examination,
          }),
          tool_call_id: 'tc1',
          name: 'get_university_information',
        }),
        new AIMessage('End-term examinations begin on December 15.'),
      ],
    };

    assert.equal(
      extractFinalAgentResponse(result),
      'End-term examinations begin on December 15.'
    );
    assert.equal(
      extractFinalAgentResponse({
        messages: [
          new ToolMessage({
            content: 'raw tool output',
            tool_call_id: 'tc1',
            name: 'get_university_information',
          }),
        ],
      }),
      ''
    );
  });
});

describe('POST /helpdesk/chat request validation (HTTP 400)', () => {
  it('rejects missing, null, invalid-type, empty, and whitespace-only prompts without invoking the agent', async () => {
    let agentInvoked = false;
    const app = createApp({
      askHelpdesk: async () => {
        agentInvoked = true;
        return 'should not run';
      },
    });

    const invalidPayloads = [
      {},
      { prompt: null },
      { prompt: '' },
      { prompt: '   \n\t  ' },
      { prompt: 123 },
      { prompt: true },
      { prompt: ['attendance'] },
      { prompt: { text: 'attendance' } },
      [],
    ];

    await withServer(app, async (baseUrl) => {
      for (const payload of invalidPayloads) {
        const { status, json } = await postJson(baseUrl, '/helpdesk/chat', payload);
        assert.equal(status, 400, `Expected HTTP 400 for ${JSON.stringify(payload)}`);
        assert.ok(json.error);
      }

      const badJsonRes = await fetch(`${baseUrl}/helpdesk/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{ invalid json',
      });
      assert.equal(badJsonRes.status, 400);
    });

    assert.equal(agentInvoked, false);
  });
});

describe('POST /helpdesk/chat acceptance scenarios via createAgent() + get_university_information', () => {
  it('Scenario 1 (Library): retrieves library info and confirms 9 PM is within operating hours', async () => {
    const requestedTopics = [];
    const universityTool = createUniversityInfoTool((topic) => {
      requestedTopics.push(topic);
      return lookupUniversityInformation(topic);
    });

    const model = createToolDrivenMockModel({
      planToolCalls: () => ['library'],
      buildResponse: (_userText, toolResults) => {
        assert.equal(toolResults[0].found, true);
        return `Yes, you can enter the library at 9 PM. ${toolResults[0].information}`;
      },
    });

    const app = createApp({ model, universityTool });

    await withServer(app, async (baseUrl) => {
      const { status, json } = await postJson(baseUrl, '/helpdesk/chat', {
        prompt: 'Can I enter the library at 9 PM?',
      });

      assert.equal(status, 200);
      assert.deepEqual(Object.keys(json), ['response']);
      assert.deepEqual(requestedTopics, ['library']);
      assert.match(json.response, /8 AM to 10 PM/i);
      assert.match(json.response, /9 PM/i);
      assert.doesNotMatch(json.response, /tool_calls|call_uni_/);
    });
  });

  it('Scenario 2 (Fees): retrieves fees info and states December 5', async () => {
    const requestedTopics = [];
    const universityTool = createUniversityInfoTool((topic) => {
      requestedTopics.push(topic);
      return lookupUniversityInformation(topic);
    });

    const model = createToolDrivenMockModel({
      planToolCalls: () => ['fees'],
      buildResponse: (_userText, toolResults) => toolResults[0].information,
    });

    const app = createApp({ model, universityTool });

    await withServer(app, async (baseUrl) => {
      const { status, json } = await postJson(baseUrl, '/helpdesk/chat', {
        prompt: 'When must I pay my semester fees?',
      });

      assert.equal(status, 200);
      assert.deepEqual(requestedTopics, ['fees']);
      assert.match(json.response, /December 5/);
    });
  });

  it('Scenario 3 (Attendance): retrieves attendance info and explains 70% is below 75% without inventing penalties', async () => {
    const requestedTopics = [];
    const universityTool = createUniversityInfoTool((topic) => {
      requestedTopics.push(topic);
      return lookupUniversityInformation(topic);
    });

    const model = createToolDrivenMockModel({
      planToolCalls: () => ['attendance'],
      buildResponse: (_userText, toolResults) =>
        `70% is below the minimum requirement. ${toolResults[0].information} No additional penalties or examination restrictions are specified in the university records.`,
    });

    const app = createApp({ model, universityTool });

    await withServer(app, async (baseUrl) => {
      const { status, json } = await postJson(baseUrl, '/helpdesk/chat', {
        prompt: 'Is 70% attendance enough?',
      });

      assert.equal(status, 200);
      assert.deepEqual(requestedTopics, ['attendance']);
      assert.match(json.response, /70%/);
      assert.match(json.response, /75%/);
      assert.match(json.response, /below/i);
    });
  });

  it('Scenario 4 (Multiple topics): retrieves both examination and fees info and includes December 15 and December 5', async () => {
    const requestedTopics = [];
    const universityTool = createUniversityInfoTool((topic) => {
      requestedTopics.push(topic);
      return lookupUniversityInformation(topic);
    });

    const model = createToolDrivenMockModel({
      planToolCalls: () => ['examination', 'fees'],
      buildResponse: (_userText, toolResults) =>
        `${toolResults[0].information} ${toolResults[1].information}`,
    });

    const app = createApp({ model, universityTool });

    await withServer(app, async (baseUrl) => {
      const { status, json } = await postJson(baseUrl, '/helpdesk/chat', {
        prompt: 'When are exams and fees due?',
      });

      assert.equal(status, 200);
      assert.deepEqual(requestedTopics, ['examination', 'fees']);
      assert.match(json.response, /December 15/);
      assert.match(json.response, /December 5/);
    });
  });

  it('Scenario 5 (Unknown information): does not invent hostel Wi-Fi password and states unavailability', async () => {
    const requestedTopics = [];
    const universityTool = createUniversityInfoTool((topic) => {
      requestedTopics.push(topic);
      return lookupUniversityInformation(topic);
    });

    const model = createToolDrivenMockModel({
      planToolCalls: () => ['hostel wifi password'],
      buildResponse: (_userText, toolResults) => {
        assert.equal(toolResults[0].found, false);
        return 'The university information system does not contain information about the hostel Wi-Fi password.';
      },
    });

    const app = createApp({ model, universityTool });

    await withServer(app, async (baseUrl) => {
      const { status, json } = await postJson(baseUrl, '/helpdesk/chat', {
        prompt: 'What is the hostel Wi-Fi password?',
      });

      assert.equal(status, 200);
      assert.deepEqual(requestedTopics, ['hostel wifi password']);
      assert.match(json.response, /does not contain|unavailable/i);
    });
  });

  it('Scenario 6 (Scholarship): explains eligibility to apply with 9.2 CGPA, not guaranteed selection', async () => {
    const requestedTopics = [];
    const universityTool = createUniversityInfoTool((topic) => {
      requestedTopics.push(topic);
      return lookupUniversityInformation(topic);
    });

    const model = createToolDrivenMockModel({
      planToolCalls: () => ['scholarship'],
      buildResponse: (_userText, toolResults) =>
        `With a 9.2 CGPA, you meet the eligibility requirement to apply: ${toolResults[0].information} However, being eligible to apply does not guarantee receiving the scholarship.`,
    });

    const app = createApp({ model, universityTool });

    await withServer(app, async (baseUrl) => {
      const { status, json } = await postJson(baseUrl, '/helpdesk/chat', {
        prompt: 'Am I guaranteed a scholarship with 9.2 CGPA?',
      });

      assert.equal(status, 200);
      assert.deepEqual(requestedTopics, ['scholarship']);
      assert.match(json.response, /eligible to apply/i);
      assert.match(json.response, /does not guarantee|not guaranteed/i);
    });
  });
});

describe('POST /helpdesk/chat upstream error handling (HTTP 502)', () => {
  it('returns HTTP 502 with generic message on Gemini failure, tool failure, and empty response', async () => {
    const failingModel = new MockToolCallingModel(() => {
      throw new Error('Gemini API error with sensitive token AIzaFakeSecret');
    });
    const appWithFailingModel = createApp({
      model: failingModel,
      universityTool: createUniversityInfoTool(),
    });

    const failingTool = createUniversityInfoTool(() => {
      throw new Error('Unexpected lookup crash');
    });
    const toolCallerModel = createToolDrivenMockModel({
      planToolCalls: () => ['fees'],
      buildResponse: () => 'Should not return when tool errored',
    });
    const appWithFailingTool = createApp({
      model: toolCallerModel,
      universityTool: failingTool,
    });

    const emptyModel = new MockToolCallingModel(() => new AIMessage('   '));
    const appWithEmptyModel = createApp({
      model: emptyModel,
      universityTool: createUniversityInfoTool(),
    });

    for (const app of [appWithFailingModel, appWithFailingTool, appWithEmptyModel]) {
      await withServer(app, async (baseUrl) => {
        const { status, json } = await postJson(baseUrl, '/helpdesk/chat', {
          prompt: 'When must I pay my semester fees?',
        });

        assert.equal(status, 502);
        assert.ok(json.error);
        assert.equal(json.response, undefined);
        assert.doesNotMatch(json.error, /AIza|Unexpected lookup crash/);
      });
    }
  });
});
