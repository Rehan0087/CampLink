const https = require('https');
const querystring = require('querystring');

const DEFAULT_TIMEOUT_MS = Number(process.env.SMS_TIMEOUT_MS || 10000);

const truthy = (value) => {
  if (value === undefined || value === null) return false;
  return ['1', 'true', 'yes', 'on'].includes(String(value).trim().toLowerCase());
};

const getSmsConfig = () => {
  const dryRun = truthy(process.env.SMS_DRY_RUN);
  const overrideTo =
    typeof process.env.SMS_OVERRIDE_TO === 'string' ? process.env.SMS_OVERRIDE_TO.trim() : '';
  const countryCallingCode =
    typeof process.env.SMS_COUNTRY_CALLING_CODE === 'string'
      ? process.env.SMS_COUNTRY_CALLING_CODE.trim()
      : '';

  const twilioAccountSid =
    typeof process.env.TWILIO_ACCOUNT_SID === 'string' ? process.env.TWILIO_ACCOUNT_SID.trim() : '';
  const twilioAuthToken =
    typeof process.env.TWILIO_AUTH_TOKEN === 'string' ? process.env.TWILIO_AUTH_TOKEN.trim() : '';
  const twilioFromNumber =
    typeof process.env.TWILIO_FROM_NUMBER === 'string' ? process.env.TWILIO_FROM_NUMBER.trim() : '';

  const twilioConfigured = Boolean(twilioAccountSid && twilioAuthToken && twilioFromNumber);

  return {
    dryRun,
    overrideTo: overrideTo || null,
    countryCallingCode: countryCallingCode || null,
    timeoutMs: Number.isFinite(DEFAULT_TIMEOUT_MS) ? DEFAULT_TIMEOUT_MS : 10000,
    twilio: twilioConfigured
      ? { accountSid: twilioAccountSid, authToken: twilioAuthToken, fromNumber: twilioFromNumber }
      : null
  };
};

// NOTE: If you can add a dependency, replace this with libphonenumber-js for correctness.
const normalizePhoneNumber = (value, config = getSmsConfig()) => {
  if (!value) return null;
  let raw = String(value).trim();
  if (!raw) return null;

  // remove common separators
  raw = raw.replace(/[\s().-]/g, '');
  // remove extra '+' signs except first position
  raw = raw.replace(/(?!^)\+/g, '');

  // support 00 prefix
  if (raw.startsWith('00')) raw = `+${raw.slice(2)}`;

  // if already E.164-ish, keep it (basic check)
  if (raw.startsWith('+')) {
    const digits = raw.slice(1).replace(/\D/g, '');
    if (!digits) return null;
    return `+${digits}`;
  }

  // local digits
  const digitsOnly = raw.replace(/\D/g, '');
  if (!digitsOnly) return null;

  const cc = config.countryCallingCode;
  if (cc && cc.startsWith('+')) {
    // common local format: starts with 0
    if (digitsOnly.startsWith('0')) return `${cc}${digitsOnly.slice(1)}`;
    return `${cc}${digitsOnly}`;
  }

  // fallback: return digits only (not ideal, but consistent with your existing behavior)
  return digitsOnly;
};

const canSendSms = (config = getSmsConfig()) => config.dryRun || Boolean(config.twilio);

const safeJsonParse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const sendTwilioSms = ({ accountSid, authToken, fromNumber }, { to, body, timeoutMs }) =>
  new Promise((resolve, reject) => {
    const postData = querystring.stringify({ To: to, From: fromNumber, Body: body });

    const req = https.request(
      {
        hostname: 'api.twilio.com',
        path: `/2010-04-01/Accounts/${accountSid}/Messages.json`,
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(postData)
        }
      },
      (res) => {
        let data = '';
        res.setEncoding('utf8');

        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          const parsed = safeJsonParse(data);
          const requestId = res.headers['x-twilio-request-id'];

          if (res.statusCode >= 200 && res.statusCode < 300) {
            // Twilio usually returns 201 for Messages create
            return resolve({
              ok: true,
              statusCode: res.statusCode,
              requestId,
              sid: parsed?.sid,
              status: parsed?.status,
              to: parsed?.to,
              from: parsed?.from,
              raw: parsed || data
            });
          }

          const msg =
            parsed?.message ||
            `Twilio SMS failed (${res.statusCode}).`;

          const err = new Error(msg);
          err.statusCode = res.statusCode;
          err.requestId = requestId;
          err.provider = 'twilio';
          // keep response short to avoid logging large bodies
          err.details = parsed ? { code: parsed.code, more_info: parsed.more_info } : String(data).slice(0, 200);

          reject(err);
        });
      }
    );

    // hard timeout
    req.setTimeout(timeoutMs || 10000, () => {
      req.destroy(new Error(`Twilio SMS request timed out after ${timeoutMs || 10000}ms`));
    });

    req.on('error', reject);
    req.write(postData);
    req.end();
  });

const sendSms = async ({ to, body }) => {
  const config = getSmsConfig();

  if (!canSendSms(config)) return { skipped: true, reason: 'SMS not configured' };

  const targetRaw = config.overrideTo || to;
  const normalizedTo = normalizePhoneNumber(targetRaw, config);
  if (!normalizedTo) return { skipped: true, reason: 'Missing/invalid phone number' };

  const msgBody = typeof body === 'string' ? body.trim() : '';
  if (!msgBody) return { skipped: true, reason: 'Missing SMS body' };

  if (config.dryRun) {
    // Avoid logging sensitive OTP content in real systems; log a masked preview if needed
    console.log(`[SMS DRY RUN] to=${normalizedTo} bodyLen=${msgBody.length}`);
    return { ok: true, provider: 'dry_run', to: normalizedTo };
  }

  if (!config.twilio) return { skipped: true, reason: 'Unsupported SMS provider config' };

  const result = await sendTwilioSms(config.twilio, {
    to: normalizedTo,
    body: msgBody,
    timeoutMs: config.timeoutMs
  });

  return { ok: true, provider: 'twilio', to: normalizedTo, sid: result.sid, status: result.status };
};

module.exports = { canSendSms, getSmsConfig, normalizePhoneNumber, sendSms };