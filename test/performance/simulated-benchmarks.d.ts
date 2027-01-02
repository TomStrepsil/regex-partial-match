/**
 * The part of the `simulated-benchmarks` contract the harness uses, declared
 * here as that package isn't on npm yet. Once it is, install it and delete
 * this file.
 */
declare module "simulated-benchmarks" {
  export interface Era<Api, E> {
    name: string;
    detect(entries: E): boolean;
    bind(entries: E): Api;
  }

  export interface Scenario<Api, State = unknown, Output = unknown> {
    name: string;
    setup?(api: Api): State | Promise<State>;
    run(api: Api, state: State): Output | Promise<Output>;
    check?(output: Awaited<Output>, state: State): void | Promise<void>;
  }

  export interface Benchmark<Api> {
    id: string;
    labels?: string[];
    scenarios: Scenario<Api>[];
  }
}
