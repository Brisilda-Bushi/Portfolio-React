// Free email checks that run in the browser:
// 1. the address is well-formed
// 2. its domain exists and has mail servers (MX records), looked up over
//    DNS-over-HTTPS. Only the domain is sent to the DNS provider.
// This cannot prove the mailbox itself exists; that needs a server.

const EMAIL_FORMAT =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\.[a-zA-Z]{2,}$/;

const DNS_OVER_HTTPS = "https://cloudflare-dns.com/dns-query";
const DNS_NXDOMAIN = 3;
const DNS_TYPE_MX = 15;
const LOOKUP_TIMEOUT_MS = 5000;

const domainCache = new Map();

export const isValidEmailFormat = (email) =>
  email.length <= 254 && EMAIL_FORMAT.test(email);

// Resolves to true (accepts mail), false (does not) or null (lookup failed)
const domainAcceptsMail = async (domain) => {
  if (domainCache.has(domain)) return domainCache.get(domain);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS);
  try {
    const url = `${DNS_OVER_HTTPS}?name=${encodeURIComponent(domain)}&type=MX`;
    const response = await fetch(url, {
      headers: { accept: "application/dns-json" },
      signal: controller.signal
    });
    if (!response.ok) return null;
    const data = await response.json();

    let result;
    if (data.Status === DNS_NXDOMAIN) {
      result = false; // domain does not exist
    } else if (data.Status !== 0) {
      return null; // DNS server problem: don't judge the address
    } else {
      const mailServers = (data.Answer || []).filter(
        (record) => record.type === DNS_TYPE_MX
      );
      // "0 ." is a null MX: the domain says it never receives mail
      result = mailServers.some((record) => !/^\d+\s+\.$/.test(record.data));
    }
    domainCache.set(domain, result);
    return result;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

// Returns "ok", "invalid-format" or "no-mail-domain".
// A failed lookup counts as "ok" so an outage never blocks real visitors.
export const checkEmail = async (rawEmail) => {
  const email = rawEmail.trim();
  if (!isValidEmailFormat(email)) return "invalid-format";

  const domain = email.split("@")[1].toLowerCase();
  const acceptsMail = await domainAcceptsMail(domain);
  return acceptsMail === false ? "no-mail-domain" : "ok";
};
