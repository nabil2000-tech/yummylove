// Ambient globals for legacy SPA code.
import "react";

declare global {
  namespace JSX {
    type Element = React.ReactElement<any, any>;
    interface IntrinsicElements {
      [elemName: string]: any;
    }
  }
}

declare module "*.json" {
  const value: any;
  export default value;
}

export {};
