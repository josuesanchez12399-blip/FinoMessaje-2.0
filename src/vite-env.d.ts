/// <reference types="vite/client" />

declare module 'gun' {
  const Gun: (options?: { peers?: string[]; localStorage?: boolean }) => {
    get: (key: string) => unknown;
  };
  export default Gun;
}
