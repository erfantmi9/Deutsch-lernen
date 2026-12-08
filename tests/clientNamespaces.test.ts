import { describe, expect, it } from "vitest";
import { clientNamespaces, declaredNamespaces, pageFiles } from "../scripts/client-namespaces";

// Each page (and the layout) sends its client components only the message namespaces it lists in
// <ClientMessages namespaces={[...]}> (components/ClientMessages.tsx). A missing namespace shows message keys instead
// of text in the browser; an extra one makes every prerendered page bigger. Fix a failure by copying the expected list.
describe("client message namespaces", () => {
  for (const file of ["app/[locale]/layout.tsx", ...pageFiles()]) {
    it(file, () => {
      const needed = clientNamespaces(file);
      const declared = declaredNamespaces(file);
      if (declared === null) expect(needed, `${file} needs <ClientMessages namespaces={[...]}>`).toEqual([]);
      else expect(declared).toEqual(needed);
    });
  }
});
