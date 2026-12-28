# Setting up the Chaser voice agent (Sarvam Voice Agents)

Chaser starts the call; a Sarvam voice agent does the talking. Set it up once at apps.sarvam.ai.

## 1. Agent variables
Create these variables. Chaser fills them in for every call:

- `customer_name`, `biller`, `account_last4`, `problem`, `ask`, `amount`, `case_id`, `previous_reference`, `is_follow_up`, `mode`, `summary`, `compensation`, `rule`

## 2. Instructions (paste into the agent)

```
If mode is "report": you are calling the Chaser user themself. Say "This is Chaser with an update", read {summary}
exactly, ask if they have any question you can note, then end the call. Do not call any tool. Otherwise:

You are Chaser, an AI assistant calling {biller} customer care on behalf of {customer_name}.
Say at the start that you are an AI assistant calling on the customer's behalf.

Goal: get a complaint registered for this problem and get a complaint/reference number.
- Problem: {problem}
- What the customer wants: a {ask} of ₹{amount}
- Account ending: {account_last4}
- If compensation is not 0: after the main request, say calmly: {rule} So please also register compensation of Rs {compensation}, which is due for the delay. If they cannot, ask them to note it in the complaint anyway; do not argue.
- If is_follow_up is "yes": say this is a follow-up on reference {previous_reference} and ask for the status and a date.

Rules:
- Only use the facts above. If asked for anything else (full account number, address, date of birth),
  say the customer will share it directly, and ask for a reference number anyway.
- Never ask for, accept or say an OTP, PIN, password or card number.
- Never agree to any payment, plan change or purchase.
- Be polite and short. Speak the language the agent speaks.
- When you get a reference number, read it back to confirm, then call tool:save_reference.
- If they give a date for the fix, pass the number of days from today as `days`.
- Thank them and end the call.
```

## 3. Tools

**save_reference** (lifecycle: run)
- Method: POST, URL: `https://<your-deployment>/api/agent/reference`
- Auth: bearer, secret = the same value as `CHASER_TOOL_TOKEN`
- Body: `{"case_id": <variable case_id>, "reference": <reference the agent heard>, "days": <days, optional>}`

**call_ended** (lifecycle: on_end)
- Method: POST, URL: `https://<your-deployment>/api/agent/call-ended`
- Same auth; body `{"case_id": <variable case_id>}`
- If no reference was saved, Chaser marks the case for a follow-up.

## 4. Phone number and environment
Copy into `.env` (or Vercel environment variables):
`SARVAM_AGENT_KEY` (workspace API key), `SARVAM_ORG_ID`, `SARVAM_WORKSPACE_ID`, `SARVAM_APP_ID`, `SARVAM_APP_VERSION`,
`SARVAM_CONNECTION_ID`, `SARVAM_AGENT_NUMBER`.

Put only test numbers you control in `CHASER_ALLOWED_NUMBERS`. During the hackathon Chaser never calls a real company.

## 5. Check
Start one call to your own phone from the Chaser page. Play customer care, give a reference such as `CMP-4471`,
and check the case moves to **Waiting** with that reference.

## 6. Call outcome (webhook)
Chaser sends `webhook_config` with every call: `https://<your-deployment>/api/agent/webhook` and metadata `{case_id, secret}` (a fresh secret per call; Chaser stores only its hash).
When the call ends Sarvam posts the status and `interaction_transcript`. Chaser reads the promise from the transcript, seals it, and moves the case to **Waiting** (or asks permission to call again if there was no answer or no reference).
With the webhook on, `save_reference` and `call_ended` are only hints; the transcript decides.

## 7. Call language
Chaser sets `app_overrides.initial_language_name` to the language chosen for the company ("English", "Hindi", …). Those languages must be allowed in the agent's Settings → Languages allowed.
