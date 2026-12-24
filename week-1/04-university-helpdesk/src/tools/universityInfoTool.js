import { tool } from 'langchain';
import { z } from 'zod';
import { lookupUniversityInformation } from '../services/universityLookup.js';

export const universityInfoInputSchema = z.object({
  topic: z
    .string()
    .trim()
    .min(1, 'Topic must be a non-empty string.')
    .describe(
      'A single university policy or campus topic to look up (for example: "attendance", "examination", "fees", "library", "assignments", or "scholarship").'
    ),
});

/**
 * Creates the reusable get_university_information LangChain custom tool.
 * Logs every execution with requested topic and match status without leaking secrets.
 */
export function createUniversityInfoTool(lookupFn = lookupUniversityInformation) {
  return tool(
    async ({ topic }) => {
      const result = lookupFn(topic);

      console.log(
        `[Tool:get_university_information] topic="${result.requestedTopic}" | found=${result.found}` +
          (result.found && result.topic ? ` | matched="${result.topic}"` : '')
      );

      if (result.found) {
        return JSON.stringify({
          found: true,
          topic: result.topic,
          information: result.information,
        });
      }

      return JSON.stringify({
        found: false,
        requestedTopic: result.requestedTopic,
        message: result.message,
      });
    },
    {
      name: 'get_university_information',
      description:
        'Retrieves official university policies and campus information for a given topic such as attendance, examination, fees, library, assignments, or scholarship. Always call this tool before answering university policy questions, and call it once per topic when multiple topics are asked.',
      schema: universityInfoInputSchema,
    }
  );
}

let cachedUniversityTool = null;

/**
 * Returns a single reusable instance of get_university_information outside request handlers.
 */
export function getUniversityInfoTool() {
  if (!cachedUniversityTool) {
    cachedUniversityTool = createUniversityInfoTool();
  }
  return cachedUniversityTool;
}
