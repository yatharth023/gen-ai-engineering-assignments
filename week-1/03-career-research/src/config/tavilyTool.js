import { TavilySearch } from '@langchain/tavily';
import { config, validateEnvConfig } from './env.js';

let tavilyTool = null;

/**
 * Returns a single reusable TavilySearch tool instance initialized outside
 * the Express request handler.
 */
export function getTavilyTool() {
  if (!tavilyTool) {
    validateEnvConfig();
    tavilyTool = new TavilySearch({
      tavilyApiKey: config.tavilyApiKey,
      maxResults: 5,
      topic: 'general',
      searchDepth: 'basic',
    });
  }

  return tavilyTool;
}
