#!/usr/bin/env node
/**
 * setup-improvmx.js
 * Automates ImprovMX email forwarding setup + DNSimple MX record configuration.
 * Usage: node setup-improvmx.js [--skip-dns] [--dry-run]
 *
 * Requires: config.json (copy from config.example.json)
 */

const fs = require('fs');
const https = require('https');

const DRY_RUN = process.argv.includes('--dry-run');
const SKIP_DNS = process.argv.includes('--skip-dns');

// Load config
let config;
try {
  config = JSON.parse(fs.readFileSync('./config.json', 'utf8'));
} catch (e) {
  console.error('❌ config.json not found. Copy config.example.json → config.json and fill in your details.');
  process.exit(1);
}

const { domain, forwardTo, aliases, dnsimple, improvmx } = config;

function httpsRequest(options, body = null) {
  return new Promise((resolve, reject) => {
    const req = https.request(options, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });
    req.on('error', reject);
    if (body) req.write(typeof body === 'string' ? body : JSON.stringify(body));
    req.end();
  });
}

// ── ImprovMX API ──────────────────────────────────────────────────────────────

function improvmxAuth() {
  return 'Basic ' + Buffer.from(`api:${improvmx.apiKey || 'free'}`).toString('base64');
}

async function improvmxAddDomain() {
  console.log(`\n📧 Adding ${domain} to ImprovMX...`);
  if (DRY_RUN) { console.log('   [dry-run] Would POST to ImprovMX domains'); return { success: true }; }

  const body = JSON.stringify({ domain, notification_email: forwardTo });
  const res = await httpsRequest({
    hostname: 'api.improvmx.com',
    path: '/v3/domains/',
    method: 'POST',
    headers: {
      'Authorization': improvmxAuth(),
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(body)
    }
  }, body);

  if (res.status === 201 || res.status === 200) {
    console.log(`   ✅ Domain added to ImprovMX`);
    return { success: true };
  } else if (res.status === 400 && JSON.stringify(res.body).includes('already')) {
    console.log(`   ℹ️  Domain already exists in ImprovMX`);
    return { success: true };
  } else {
    console.log(`   ⚠️  ImprovMX response: ${res.status} — ${JSON.stringify(res.body)}`);
    return { success: false, error: res.body };
  }
}

async function improvmxAddAlias(alias) {
  if (DRY_RUN) { console.log(`   [dry-run] Would create alias ${alias}@${domain} → ${forwardTo}`); return; }

  const body = JSON.stringify({ alias, forward: forwardTo });
  const res = await httpsRequest({
    hostname: 'api.improvmx.com',
    path: `/v3/domains/${domain}/aliases/`,
    method: 'POST',
    headers: {
      'Authorization': improvmxAuth(),
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(body)
    }
  }, body);

  if (res.status === 201 || res.status === 200) {
    console.log(`   ✅ Alias created: ${alias}@${domain} → ${forwardTo}`);
  } else {
    console.log(`   ⚠️  Alias ${alias}@${domain}: ${res.status} — ${JSON.stringify(res.body)}`);
  }
}

// ── DNSimple API ──────────────────────────────────────────────────────────────

async function dnsimpleFindZone() {
  const res = await httpsRequest({
    hostname: 'api.dnsimple.com',
    path: `/v2/${dnsimple.accountId}/zones/${domain}`,
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${dnsimple.apiToken}`,
      'Accept': 'application/json'
    }
  });
  if (res.status === 200) return true;
  console.log(`   ⚠️  Zone not found in DNSimple: ${domain}`);
  return false;
}

async function dnsimpleAddMXRecord(value, priority) {
  if (DRY_RUN) { console.log(`   [dry-run] Would add MX record: ${value} (priority ${priority})`); return; }

  const body = JSON.stringify({
    type: 'MX',
    name: '',
    content: value,
    priority,
    ttl: 3600
  });

  const res = await httpsRequest({
    hostname: 'api.dnsimple.com',
    path: `/v2/${dnsimple.accountId}/zones/${domain}/records`,
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${dnsimple.apiToken}`,
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(body)
    }
  }, body);

  if (res.status === 201) {
    console.log(`   ✅ MX record added: ${value} (priority ${priority})`);
  } else {
    console.log(`   ⚠️  MX record ${value}: ${res.status} — ${JSON.stringify(res.body)}`);
  }
}

// ── Verification ──────────────────────────────────────────────────────────────

function printVerificationInstructions() {
  console.log('\n📋 Verification Steps:');
  console.log(`   1. Wait 10–30 minutes for DNS to propagate`);
  console.log(`   2. Run: dig MX ${domain}`);
  console.log(`      Expected: mx1.improvmx.com (priority 10)`);
  console.log(`              mx2.improvmx.com (priority 20)`);
  console.log(`   3. Send a test email to hello@${domain}`);
  console.log(`      Expected: arrives in ${forwardTo} within 2 minutes`);
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  console.log('🚀 ImprovMX Email Setup');
  console.log(`   Domain: ${domain}`);
  console.log(`   Forward to: ${forwardTo}`);
  console.log(`   Aliases: ${aliases.join(', ')}`);
  console.log(`   Mode: ${DRY_RUN ? 'DRY RUN' : 'LIVE'}${SKIP_DNS ? ' + SKIP DNS' : ''}\n`);

  // Step 1: Add domain to ImprovMX
  const domainResult = await improvmxAddDomain();
  if (!domainResult.success && !DRY_RUN) {
    console.log('\n❌ Failed to add domain to ImprovMX. Check your API key or create account at improvmx.com first.');
    process.exit(1);
  }

  // Step 2: Create aliases
  console.log('\n📬 Creating email aliases...');
  for (const alias of aliases) {
    await improvmxAddAlias(alias);
    await new Promise(r => setTimeout(r, 200)); // small delay
  }

  // Step 3: Set MX records via DNSimple
  if (!SKIP_DNS) {
    if (!dnsimple?.accountId || !dnsimple?.apiToken) {
      console.log('\n⚠️  DNSimple credentials not configured. Skipping DNS setup.');
      console.log('   Add these MX records manually:');
      console.log('   MX  @  mx1.improvmx.com  priority 10');
      console.log('   MX  @  mx2.improvmx.com  priority 20');
    } else {
      console.log('\n🌐 Setting MX records via DNSimple...');
      const zoneExists = DRY_RUN ? true : await dnsimpleFindZone();
      if (zoneExists) {
        await dnsimpleAddMXRecord('mx1.improvmx.com', 10);
        await dnsimpleAddMXRecord('mx2.improvmx.com', 20);
        console.log('   ✅ MX records configured');
      }
    }
  } else {
    console.log('\nℹ️  DNS setup skipped (--skip-dns). Add MX records manually:');
    console.log('   MX  @  mx1.improvmx.com  priority 10');
    console.log('   MX  @  mx2.improvmx.com  priority 20');
  }

  printVerificationInstructions();
  console.log('\n✅ Setup complete!');
}

main().catch(e => {
  console.error('❌ Setup failed:', e.message);
  process.exit(1);
});
