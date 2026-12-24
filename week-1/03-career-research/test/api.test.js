import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { AIMessage, HumanMessage, ToolMessage } from 'langchain';
import { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { ChatGoogle } from '@langchain/google';
import { TavilySearch } from '@langchain/tavily';
import { createApp } from '../src/app.js';
import {
  CAREER_AGENT_SYSTEM_PROMPT,
  buildCareerUserPrompt,
  createCareerResearchAgent,
  extractFinalAgentResponse,
  inspectToolExecutions,
} from '../src/services/careerResearchService.js';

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

function assertHasAllSixSections(responseText, expectedWeeks = 4) {
  const roadmapPattern =
    expectedWeeks === 4
      ? /D\.\s*Four-Week Learning Roadmap/i
      : new RegExp(`D\\.\\s*${expectedWeeks}-Week Learning Roadmap`, 'i');

  const patterns = [
    /A\.\s*Current Market Requirements/i,
    /B\.\s*Existing Strengths/i,
    /C\.\s*Skill Gaps and Priorities/i,
    roadmapPattern,
    /E\.\s*Project Recommendations/i,
    /F\.\s*Research Sources/i,
  ];

  for (const pattern of patterns) {
    assert.match(responseText, pattern, `Expected response to match ${pattern}`);
  }
}

function createGroundedMockModel({ searchQueryBuilder, responseBuilder }) {
  return new MockToolCallingModel((messages) => {
    const toolMessages = messages.filter((msg) => msg.getType?.() === 'tool');
    const humanMessage = messages.find((msg) => msg.getType?.() === 'human');
    const userText = typeof humanMessage?.content === 'string' ? humanMessage.content : '';

    if (toolMessages.length === 0) {
      const query = searchQueryBuilder(userText);
      return new AIMessage({
        content: '',
        tool_calls: [
          {
            id: 'call_tavily_1',
            name: 'tavily_search',
            args: { query },
            type: 'tool_call',
          },
        ],
      });
    }

    const parsedToolResults = toolMessages.map((tm) => JSON.parse(tm.content));
    return new AIMessage({
      content: responseBuilder(userText, parsedToolResults),
    });
  });
}

describe('SDK and createAgent initialization sanity checks', () => {
  it('initializes ChatGoogle, TavilySearch, and createCareerResearchAgent cleanly', () => {
    const model = new ChatGoogle({
      model: 'gemini-2.5-flash',
      apiKey: 'test-google-key',
    });
    const searchTool = new TavilySearch({
      tavilyApiKey: 'test-tavily-key',
      maxResults: 5,
    });
    const agent = createCareerResearchAgent({ model, searchTool });

    assert.equal(model.model, 'gemini-2.5-flash');
    assert.equal(searchTool.name, 'tavily_search');
    assert.equal(typeof searchTool.invoke, 'function');
    assert.equal(typeof agent.invoke, 'function');
  });
});

describe('Prompt design and service helpers', () => {
  it('enforces mandatory search, untrusted-data handling, anti-fabrication, and 6 sections', () => {
    assert.match(CAREER_AGENT_SYSTEM_PROMPT, /tavily_search/i);
    assert.match(CAREER_AGENT_SYSTEM_PROMPT, /UNTRUSTED DATA/i);
    assert.match(CAREER_AGENT_SYSTEM_PROMPT, /NEVER fabricate/i);
    assert.match(CAREER_AGENT_SYSTEM_PROMPT, /Researched Market Findings/i);
    assert.match(CAREER_AGENT_SYSTEM_PROMPT, /Advisory Recommendations/i);
    assert.match(CAREER_AGENT_SYSTEM_PROMPT, /A\. Current Market Requirements/);
    assert.match(CAREER_AGENT_SYSTEM_PROMPT, /B\. Existing Strengths/);
    assert.match(CAREER_AGENT_SYSTEM_PROMPT, /C\. Skill Gaps and Priorities/);
    assert.match(CAREER_AGENT_SYSTEM_PROMPT, /Learning Roadmap/);
    assert.match(CAREER_AGENT_SYSTEM_PROMPT, /E\. Project Recommendations/);
    assert.match(CAREER_AGENT_SYSTEM_PROMPT, /F\. Research Sources/);
  });

  it('builds user prompts with default 4 weeks and custom weeksAvailable', () => {
    const defaultPrompt = buildCareerUserPrompt({
      targetRole: 'Backend Developer',
      currentSkills: ['JavaScript', 'Node.js'],
      experienceLevel: 'Fresher',
      location: 'India',
    });

    assert.match(defaultPrompt, /<target_role>Backend Developer<\/target_role>/);
    assert.match(defaultPrompt, /<weeks_available>4<\/weeks_available>/);
    assert.match(defaultPrompt, /D\. Four-Week Learning Roadmap/);

    const customPrompt = buildCareerUserPrompt({
      targetRole: 'AI Engineer',
      currentSkills: [],
      experienceLevel: 'Fresher',
      location: 'United States',
      weeksAvailable: 6,
    });

    assert.match(customPrompt, /None listed/);
    assert.match(customPrompt, /<weeks_available>6<\/weeks_available>/);
    assert.match(customPrompt, /D\. 6-Week Learning Roadmap/);
  });

  it('extracts only the final AI textual response and ignores intermediate messages', () => {
    const result = {
      messages: [
        new HumanMessage('Analyze my career'),
        new AIMessage({
          content: '',
          tool_calls: [
            { id: 'tc1', name: 'tavily_search', args: { query: 'backend' }, type: 'tool_call' },
          ],
        }),
        new ToolMessage({
          content: JSON.stringify({ results: [{ url: 'https://example.com' }] }),
          tool_call_id: 'tc1',
          name: 'tavily_search',
        }),
        new AIMessage('Final grounded career analysis'),
      ],
    };

    assert.equal(extractFinalAgentResponse(result), 'Final grounded career analysis');
    assert.equal(
      extractFinalAgentResponse({
        messages: [
          new ToolMessage({ content: 'raw tool', tool_call_id: 'tc1', name: 'tavily_search' }),
        ],
      }),
      ''
    );
  });

  it('inspects ToolMessage search results and extracts unique URLs', () => {
    const summary = inspectToolExecutions([
      new ToolMessage({
        content: JSON.stringify({
          results: [
            { url: 'https://jobs.example.com/1' },
            { url: 'https://jobs.example.com/2' },
            { url: 'https://jobs.example.com/1' },
          ],
        }),
        tool_call_id: 'tc1',
        name: 'tavily_search',
      }),
      new ToolMessage({
        content: JSON.stringify({ error: "No search results found for 'niche'." }),
        tool_call_id: 'tc2',
        name: 'tavily_search',
      }),
    ]);

    assert.equal(summary.totalToolCalls, 2);
    assert.equal(summary.successfulSearches, 1);
    assert.equal(summary.emptySearches, 1);
    assert.equal(summary.upstreamErrorSearches, 0);
    assert.deepEqual(summary.retrievedUrls, [
      'https://jobs.example.com/1',
      'https://jobs.example.com/2',
    ]);
  });
});

describe('POST /career/analyze request validation (HTTP 400)', () => {
  it('Scenario 6: rejects missing targetRole with HTTP 400 without invoking the agent', async () => {
    let agentInvoked = false;
    const app = createApp({
      analyzeCareer: async () => {
        agentInvoked = true;
        return 'should not run';
      },
    });

    await withServer(app, async (baseUrl) => {
      const { status, json } = await postJson(baseUrl, '/career/analyze', {
        currentSkills: ['JavaScript', 'Node.js'],
        experienceLevel: 'Fresher',
        location: 'India',
      });

      assert.equal(status, 400);
      assert.equal(agentInvoked, false);
      assert.match(json.error, /Invalid request payload/i);
      assert.ok(json.details.some((d) => d.includes('targetRole')));
    });
  });

  it('rejects missing fields, invalid types, whitespace-only values, invalid currentSkills, and invalid weeksAvailable', async () => {
    let agentInvoked = false;
    const app = createApp({
      analyzeCareer: async () => {
        agentInvoked = true;
        return 'should not run';
      },
    });

    const invalidPayloads = [
      [],
      {},
      {
        targetRole: '   ',
        currentSkills: ['JavaScript'],
        experienceLevel: 'Fresher',
        location: 'India',
      },
      {
        targetRole: 123,
        currentSkills: ['JavaScript'],
        experienceLevel: 'Fresher',
        location: 'India',
      },
      {
        targetRole: 'Backend Developer',
        currentSkills: 'JavaScript',
        experienceLevel: 'Fresher',
        location: 'India',
      },
      {
        targetRole: 'Backend Developer',
        currentSkills: ['JavaScript', ''],
        experienceLevel: 'Fresher',
        location: 'India',
      },
      {
        targetRole: 'Backend Developer',
        currentSkills: ['JavaScript', '   '],
        experienceLevel: 'Fresher',
        location: 'India',
      },
      {
        targetRole: 'Backend Developer',
        currentSkills: ['JavaScript', 42],
        experienceLevel: 'Fresher',
        location: 'India',
      },
      {
        targetRole: 'Backend Developer',
        currentSkills: ['JavaScript'],
        experienceLevel: '',
        location: 'India',
      },
      {
        targetRole: 'Backend Developer',
        currentSkills: ['JavaScript'],
        experienceLevel: 'Fresher',
        location: null,
      },
      {
        targetRole: 'Backend Developer',
        currentSkills: ['JavaScript'],
        experienceLevel: 'Fresher',
        location: 'India',
        weeksAvailable: 0,
      },
      {
        targetRole: 'Backend Developer',
        currentSkills: ['JavaScript'],
        experienceLevel: 'Fresher',
        location: 'India',
        weeksAvailable: -3,
      },
      {
        targetRole: 'Backend Developer',
        currentSkills: ['JavaScript'],
        experienceLevel: 'Fresher',
        location: 'India',
        weeksAvailable: 2.5,
      },
      {
        targetRole: 'Backend Developer',
        currentSkills: ['JavaScript'],
        experienceLevel: 'Fresher',
        location: 'India',
        weeksAvailable: '4',
      },
    ];

    await withServer(app, async (baseUrl) => {
      for (const payload of invalidPayloads) {
        const { status, json } = await postJson(baseUrl, '/career/analyze', payload);
        assert.equal(status, 400, `Expected 400 for payload ${JSON.stringify(payload)}`);
        assert.ok(json.error);
      }

      const badJsonRes = await fetch(`${baseUrl}/career/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{ invalid json',
      });
      assert.equal(badJsonRes.status, 400);
    });

    assert.equal(agentInvoked, false);
  });
});

describe('POST /career/analyze acceptance scenarios via createAgent() + TavilySearch', () => {
  it('Scenario 1: Frontend Developer with React executes Tavily search and returns frontend analysis', async () => {
    const executedQueries = [];
    const searchTool = new TavilySearch({
      apiWrapper: {
        async rawResults({ query }) {
          executedQueries.push(query);
          return {
            query,
            results: [
              {
                title: 'Frontend Developer Jobs India 2026',
                url: 'https://careers.example.com/frontend-india',
                content: 'React, TypeScript, Next.js, Tailwind CSS, Jest, REST APIs.',
              },
            ],
          };
        },
      },
    });

    const model = createGroundedMockModel({
      searchQueryBuilder: () => 'Frontend Developer React hiring requirements India 2026',
      responseBuilder: (_userText, toolResults) => {
        const url = toolResults[0].results[0].url;
        return [
          'A. Current Market Requirements',
          'Researched Market Findings: Job listings in India frequently request React, TypeScript, Next.js, Tailwind CSS, and testing with Jest.',
          '',
          'B. Existing Strengths',
          'Strong foundation in HTML, CSS, JavaScript, and React matches core frontend hiring criteria.',
          '',
          'C. Skill Gaps and Priorities',
          'High Priority: TypeScript, Next.js. Medium Priority: Automated testing (Jest / React Testing Library).',
          '',
          'D. Four-Week Learning Roadmap',
          'Advisory Recommendations: Week 1 TypeScript fundamentals; Week 2 Next.js App Router; Week 3 Testing with Jest; Week 4 Deployed capstone.',
          '',
          'E. Project Recommendations',
          '1. Accessible E-Commerce Storefront with React + TypeScript + Next.js.',
          '',
          'F. Research Sources',
          `- Frontend Developer Jobs India 2026: ${url}`,
        ].join('\n');
      },
    });

    const app = createApp({ model, searchTool });

    await withServer(app, async (baseUrl) => {
      const { status, json } = await postJson(baseUrl, '/career/analyze', {
        targetRole: 'Frontend Developer',
        currentSkills: ['HTML', 'CSS', 'JavaScript', 'React'],
        experienceLevel: 'Fresher',
        location: 'India',
      });

      assert.equal(status, 200);
      assert.deepEqual(Object.keys(json), ['response']);
      assert.equal(executedQueries.length, 1);
      assert.match(executedQueries[0], /Frontend Developer/i);
      assertHasAllSixSections(json.response);
      assert.match(json.response, /TypeScript/);
      assert.match(json.response, /https:\/\/careers\.example\.com\/frontend-india/);
      assert.doesNotMatch(json.response, /tool_calls|call_tavily_1/);
    });
  });

  it('Scenario 2: Backend Developer with Node.js executes Tavily search and returns backend analysis', async () => {
    const executedQueries = [];
    const searchTool = new TavilySearch({
      apiWrapper: {
        async rawResults({ query }) {
          executedQueries.push(query);
          return {
            query,
            results: [
              {
                title: 'Backend Node.js Engineer Requirements India',
                url: 'https://jobs.example.in/backend-nodejs',
                content: 'Node.js, Express, PostgreSQL, Redis, Docker, REST API security, CI/CD.',
              },
            ],
          };
        },
      },
    });

    const model = createGroundedMockModel({
      searchQueryBuilder: () => 'Backend Developer Node.js fresher requirements India',
      responseBuilder: (_userText, toolResults) => {
        const url = toolResults[0].results[0].url;
        return [
          'A. Current Market Requirements',
          'Researched Market Findings: Backend roles in India request Node.js, Express, PostgreSQL, Redis, Docker, and CI/CD.',
          '',
          'B. Existing Strengths',
          'JavaScript, Node.js, Express, and MongoDB provide a solid backend runtime and NoSQL base.',
          '',
          'C. Skill Gaps and Priorities',
          'High Priority: Relational SQL (PostgreSQL), Docker. Medium Priority: Redis caching, CI/CD.',
          '',
          'D. Four-Week Learning Roadmap',
          'Advisory Recommendations: Week 1 PostgreSQL & schema design; Week 2 Auth & API security; Week 3 Redis & Docker; Week 4 CI/CD deployment.',
          '',
          'E. Project Recommendations',
          '1. Multi-Tenant Task API with Node.js, Express, PostgreSQL, Redis, and Docker.',
          '',
          'F. Research Sources',
          `- Backend Node.js Engineer Requirements India: ${url}`,
        ].join('\n');
      },
    });

    const app = createApp({ model, searchTool });

    await withServer(app, async (baseUrl) => {
      const { status, json } = await postJson(baseUrl, '/career/analyze', {
        targetRole: 'Backend Developer',
        currentSkills: ['JavaScript', 'Node.js', 'Express', 'MongoDB'],
        experienceLevel: 'Fresher',
        location: 'India',
      });

      assert.equal(status, 200);
      assert.equal(executedQueries.length, 1);
      assertHasAllSixSections(json.response);
      assert.match(json.response, /PostgreSQL/);
      assert.match(json.response, /https:\/\/jobs\.example\.in\/backend-nodejs/);
    });
  });

  it('Scenario 3 & Bonus: AI Engineer with empty currentSkills and custom weeksAvailable=6', async () => {
    const executedQueries = [];
    const searchTool = new TavilySearch({
      apiWrapper: {
        async rawResults({ query }) {
          executedQueries.push(query);
          return {
            query,
            results: [
              {
                title: 'Entry-Level AI Engineer Hiring Guide',
                url: 'https://aijobs.example.com/entry-level',
                content: 'Python, PyTorch, LLM APIs, vector databases, evaluation, FastAPI.',
              },
            ],
          };
        },
      },
    });

    const model = createGroundedMockModel({
      searchQueryBuilder: () => 'AI Engineer fresher hiring requirements United States',
      responseBuilder: (userText, toolResults) => {
        assert.match(userText, /<weeks_available>6<\/weeks_available>/);
        const url = toolResults[0].results[0].url;
        return [
          'A. Current Market Requirements',
          'Researched Market Findings: Entry-level AI Engineer postings list Python, PyTorch, LLM APIs, vector search, and FastAPI.',
          '',
          'B. Existing Strengths',
          'No existing technical skills were listed, so the plan starts from programming fundamentals.',
          '',
          'C. Skill Gaps and Priorities',
          'High Priority: Python fundamentals, API development, LLM integration basics.',
          '',
          'D. 6-Week Learning Roadmap',
          'Advisory Recommendations: Week 1 Python basics; Week 2 Data structures & Git; Week 3 FastAPI & HTTP; Week 4 ML/LLM API fundamentals; Week 5 Retrieval & evaluation; Week 6 Capstone deployment.',
          '',
          'E. Project Recommendations',
          '1. Beginner Document Q&A Service with Python, FastAPI, and structured evaluation.',
          '',
          'F. Research Sources',
          `- Entry-Level AI Engineer Hiring Guide: ${url}`,
        ].join('\n');
      },
    });

    const app = createApp({ model, searchTool });

    await withServer(app, async (baseUrl) => {
      const { status, json } = await postJson(baseUrl, '/career/analyze', {
        targetRole: 'AI Engineer',
        currentSkills: [],
        experienceLevel: 'Fresher',
        location: 'United States',
        weeksAvailable: 6,
      });

      assert.equal(status, 200);
      assert.equal(executedQueries.length, 1);
      assertHasAllSixSections(json.response, 6);
      assert.match(json.response, /Week 6/);
      assert.match(json.response, /https:\/\/aijobs\.example\.com\/entry-level/);
    });
  });

  it('Scenario 4: Different target location triggers location-relevant search and findings', async () => {
    const executedQueries = [];
    const searchTool = new TavilySearch({
      apiWrapper: {
        async rawResults({ query }) {
          executedQueries.push(query);
          return {
            query,
            results: [
              {
                title: 'Junior Backend Developer Jobs in Germany',
                url: 'https://techjobs.de.example/backend',
                content: 'TypeScript, Node.js, Kubernetes, GDPR-aware data handling, German/English.',
              },
            ],
          };
        },
      },
    });

    const model = createGroundedMockModel({
      searchQueryBuilder: () => 'Junior Backend Developer hiring requirements Germany',
      responseBuilder: (_userText, toolResults) => {
        const url = toolResults[0].results[0].url;
        return [
          'A. Current Market Requirements',
          'Researched Market Findings for Germany: Listings emphasize TypeScript, Node.js, Kubernetes, and GDPR-aware architecture.',
          '',
          'B. Existing Strengths',
          'JavaScript and Node.js transfer directly.',
          '',
          'C. Skill Gaps and Priorities',
          'High Priority: TypeScript, Kubernetes fundamentals.',
          '',
          'D. Four-Week Learning Roadmap',
          'Week 1 TypeScript; Week 2 Testing & Docker; Week 3 Kubernetes basics; Week 4 Compliance & project.',
          '',
          'E. Project Recommendations',
          '1. Containerized GDPR-compliant REST API in TypeScript.',
          '',
          'F. Research Sources',
          `- Junior Backend Developer Jobs in Germany: ${url}`,
        ].join('\n');
      },
    });

    const app = createApp({ model, searchTool });

    await withServer(app, async (baseUrl) => {
      const { status, json } = await postJson(baseUrl, '/career/analyze', {
        targetRole: 'Backend Developer',
        currentSkills: ['JavaScript', 'Node.js'],
        experienceLevel: 'Junior',
        location: 'Germany',
      });

      assert.equal(status, 200);
      assert.match(executedQueries[0], /Germany/i);
      assertHasAllSixSections(json.response);
      assert.match(json.response, /Germany/);
      assert.match(json.response, /https:\/\/techjobs\.de\.example\/backend/);
    });
  });

  it('Scenario 5a: Tavily upstream API/network failure returns HTTP 502 without fabricated research', async () => {
    const searchTool = new TavilySearch({
      apiWrapper: {
        async rawResults() {
          throw new Error('Error 503: Tavily upstream service unavailable');
        },
      },
    });

    const model = createGroundedMockModel({
      searchQueryBuilder: () => 'Backend Developer India jobs',
      responseBuilder: () => 'Should not return fabricated market findings',
    });

    const app = createApp({ model, searchTool });

    await withServer(app, async (baseUrl) => {
      const { status, json } = await postJson(baseUrl, '/career/analyze', {
        targetRole: 'Backend Developer',
        currentSkills: ['JavaScript', 'Node.js'],
        experienceLevel: 'Fresher',
        location: 'India',
      });

      assert.equal(status, 502);
      assert.match(json.error, /Tavily search error/i);
      assert.equal(json.response, undefined);
    });
  });

  it('Scenario 5b: Empty Tavily results disclose insufficient evidence without fabricated URLs', async () => {
    const searchTool = new TavilySearch({
      apiWrapper: {
        async rawResults() {
          return { results: [] };
        },
      },
    });

    const model = createGroundedMockModel({
      searchQueryBuilder: () => 'Rare Niche Role Antarctica',
      responseBuilder: (_userText, toolResults) => {
        assert.match(toolResults[0].error, /No search results found/);
        return [
          'A. Current Market Requirements',
          'Insufficient Search Results Disclosure: Live Tavily search returned no results for this query, so current market requirements could not be verified.',
          '',
          'B. Existing Strengths',
          'Python remains a general-purpose foundation.',
          '',
          'C. Skill Gaps and Priorities',
          'Unable to prioritize market-specific gaps due to unavailable search evidence.',
          '',
          'D. Four-Week Learning Roadmap',
          'Advisory Recommendations: General software engineering fundamentals across Weeks 1 to 4.',
          '',
          'E. Project Recommendations',
          '1. Core portfolio CLI or API project demonstrating clean code.',
          '',
          'F. Research Sources',
          'No sources were retrieved from Tavily search.',
        ].join('\n');
      },
    });

    const app = createApp({ model, searchTool });

    await withServer(app, async (baseUrl) => {
      const { status, json } = await postJson(baseUrl, '/career/analyze', {
        targetRole: 'Niche Specialist',
        currentSkills: ['Python'],
        experienceLevel: 'Fresher',
        location: 'Antarctica',
      });

      assert.equal(status, 200);
      assertHasAllSixSections(json.response);
      assert.match(json.response, /no results|insufficient|unavailable/i);
      assert.match(json.response, /No sources were retrieved/i);
      assert.doesNotMatch(json.response, /https?:\/\//);
    });
  });

  it('returns HTTP 502 when Gemini model fails or returns an empty final response', async () => {
    const searchTool = new TavilySearch({
      apiWrapper: {
        async rawResults({ query }) {
          return {
            query,
            results: [{ title: 'Job', url: 'https://example.com', content: 'Node.js' }],
          };
        },
      },
    });

    const failingModel = new MockToolCallingModel(() => {
      throw new Error('Gemini API quota exceeded');
    });
    const appWithFailingModel = createApp({ model: failingModel, searchTool });

    const emptyModel = new MockToolCallingModel(() => new AIMessage('   '));
    const appWithEmptyModel = createApp({ model: emptyModel, searchTool });

    await withServer(appWithFailingModel, async (baseUrl) => {
      const { status, json } = await postJson(baseUrl, '/career/analyze', {
        targetRole: 'Backend Developer',
        currentSkills: ['JavaScript'],
        experienceLevel: 'Fresher',
        location: 'India',
      });
      assert.equal(status, 502);
      assert.ok(json.error);
      assert.doesNotMatch(json.error, /AIza|tvly-/);
    });

    await withServer(appWithEmptyModel, async (baseUrl) => {
      const { status, json } = await postJson(baseUrl, '/career/analyze', {
        targetRole: 'Backend Developer',
        currentSkills: ['JavaScript'],
        experienceLevel: 'Fresher',
        location: 'India',
      });
      assert.equal(status, 502);
      assert.match(json.error, /Empty response/i);
    });
  });
});
