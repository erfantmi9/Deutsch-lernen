import type { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";

/**
 * Gives the client components below it only the message namespaces in `namespaces`.
 *
 * A bare <NextIntlClientProvider> sends the whole message file (65-72 KB) to the browser, and it is stored twice in
 * every prerendered page (.html and .rsc): about half of each deployment. So the layout and every page list what their
 * client components use. The nearest provider wins and does not merge with the one above it, so a page lists every
 * namespace used below it, not only new ones. `npx tsx scripts/client-namespaces.ts` prints what each page needs, and
 * tests/clientNamespaces.test.ts fails when a list misses one.
 */
export default async function ClientMessages({ namespaces, children }: { namespaces: string[]; children: ReactNode }) {
  const all = await getMessages();
  const messages = Object.fromEntries(namespaces.filter((n) => n in all).map((n) => [n, all[n]]));
  return <NextIntlClientProvider messages={messages}>{children}</NextIntlClientProvider>;
}
