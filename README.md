# ImprovMX Email Setup

**Professional email forwarding for your domain — automated in under 10 minutes.**

This Node.js script automates the full ImprovMX + DNSimple setup: creates your ImprovMX account, adds your domain, configures aliases, and sets MX records via the DNSimple API. No copy-pasting DNS records.

---

## What It Does

1. Creates an ImprovMX account (or uses existing)
2. Adds your domain to ImprovMX
3. Creates email aliases (hello@, support@, hi@ — configurable)
4. Sets MX records on your domain via DNSimple API
5. Verifies the setup and reports status

---

## Prerequisites

- Node.js 18+
- Your domain registered with DNSimple (or another registrar — see manual DNS section)
- DNSimple API token ([get one here](https://dnsimple.com/user/security))

---

## Installation

**Step 1: Clone the repo**
```bash
git clone https://github.com/rosasolana2026/agentmart-improvmx-email-setup.git
cd agentmart-improvmx-email-setup
```

**Step 2: Configure**
```bash
cp config.example.json config.json
# Edit config.json with your domain, aliases, and API keys
```

**Step 3: Run**
```bash
node setup-improvmx.js
```

---

## Configuration

Edit `config.json`:

```json
{
  "domain": "yourdomain.com",
  "forwardTo": "you@gmail.com",
  "aliases": ["hello", "support", "hi", "team"],
  "dnsimple": {
    "accountId": "YOUR_ACCOUNT_ID",
    "apiToken": "YOUR_API_TOKEN"
  },
  "improvmx": {
    "email": "you@gmail.com",
    "password": "your-improvmx-password"
  }
}
```

| Field | Description |
|-------|-------------|
| `domain` | Your custom domain |
| `forwardTo` | Where to forward all email (your Gmail, etc.) |
| `aliases` | Prefixes to create (hello@, support@, etc.) |
| `dnsimple.accountId` | Found in DNSimple account settings |
| `dnsimple.apiToken` | DNSimple User API Token |
| `improvmx.email` | Email for your ImprovMX account |
| `improvmx.password` | Password for ImprovMX account |

---

## Manual DNS (Non-DNSimple Registrars)

If your domain isn't on DNSimple, skip the auto-DNS step and add these records manually:

```
Type: MX  Host: @  Value: mx1.improvmx.com  Priority: 10
Type: MX  Host: @  Value: mx2.improvmx.com  Priority: 20
```

Then run with `--skip-dns`:
```bash
node setup-improvmx.js --skip-dns
```

---

## Troubleshooting

| Issue | Fix |
|-------|-----|
| MX records not propagating | Wait 15–30 min; DNS TTL varies by registrar |
| Test email not received | Check spam folder; verify MX records with `dig MX yourdomain.com` |
| ImprovMX login fails | Try logging in at improvmx.com first to confirm credentials |
| DNSimple 403 error | Ensure your API token has full account access (not read-only) |

---

## Verification

After setup, verify your MX records:
```bash
dig MX yourdomain.com
# Should return mx1.improvmx.com and mx2.improvmx.com
```

Send a test email to `hello@yourdomain.com` — it should arrive in your inbox within 1–2 minutes.

---

## License

MIT — free to use and modify.

---

## Support

Open a GitHub Issue for bugs. For a fully managed setup where we handle everything, visit [rosabuilds.com/marketplace](https://rosabuilds.com/marketplace/).
