import { AsyncLocalStorage } from 'node:async_hooks';

const requestContextStorage = new AsyncLocalStorage();

/**
 * Runs a callback with per-request authorization metadata isolated from other requests.
 */
export function runWithRequestContext(context, fn) {
  return requestContextStorage.run(context, fn);
}

/**
 * Returns whether the current request explicitly authorized adding an in-memory expense.
 */
export function isAddExpenseAuthorized() {
  return requestContextStorage.getStore()?.authorizeAddExpense === true;
}
