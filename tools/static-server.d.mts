export interface StaticServerHandle {
  url: string;
  baseUrl: string;
  close: () => Promise<void>;
}

export declare function startStaticServer(options: {
  root: string;
  mount?: string;
  port?: number;
  host?: string;
}): Promise<StaticServerHandle>;
