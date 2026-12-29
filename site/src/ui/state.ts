import type { GoalId, Lang, Message } from "../engine/types.ts";

export interface AppState {
  readonly messages: readonly Message[];
  readonly names: { readonly me: string; readonly them: string };
  readonly goal: GoalId;
  /** Coach notes that come with a sample. */
  readonly notes: ReadonlyArray<{ readonly message: number; readonly note: string }>;
  readonly lang: Lang;
  /** True while the user is still checking the transcript. */
  readonly editing: boolean;
  readonly draft: string;
}

export interface Store {
  get(): AppState;
  set(change: Partial<AppState>): void;
  subscribe(listener: (state: AppState, previous: AppState) => void): void;
}

/** Everything lives in memory: closing the tab forgets the conversation. */
export function createStore(initial: AppState): Store {
  let state = initial;
  const listeners: Array<(state: AppState, previous: AppState) => void> = [];
  return {
    get: () => state,
    set(change) {
      const previous = state;
      state = { ...state, ...change };
      for (const listener of listeners) listener(state, previous);
    },
    subscribe: (listener) => void listeners.push(listener),
  };
}
