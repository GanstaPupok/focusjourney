# Security

Use only reviewed configs and synthetic fixtures in a disposable environment.
Enter and Space can submit forms. File URLs can read local resources. Loopback
can reach other services on your machine. The CLI writes report.json and
report.html into the output directory and replaces existing reports. Use a
fresh directory that you control. Treat logs and reports as sensitive.

Local mode rejects remote starting URLs and hosted file URLs, filters routed
requests, blocks service workers and closes WebSockets. A Chromium proxy
setting directs non-loopback HTTP traffic to loopback port 1 as a fallback
for redirects. This assumes nothing is listening there. These measures do
not guarantee isolation. For strict offline runs enforce egress restrictions
outside the browser. Do not run hostile pages or untrusted executables.

`--allow-remote` removes the network restrictions except service worker blocking.
The API uses the caller's page and has no built-in network policy.

For a suspected vulnerability, use **Security → Report a vulnerability** on
the canonical repository if available. Otherwise request a private contact
through a neutral issue with no details. Do not share sensitive reproductions
publicly. Include affected versions and a minimal sanitized test privately.
This candidate has no guaranteed response time or maintenance window.

Guided recording accepts only a reviewed synthetic standalone HTML file.
Use the command vocabulary in docs/record.md. Never enter private text or
credentials. Shell history and terminal echo are outside the application.
Read each draft before adding its URL. Replay uses normal CLI networking.
