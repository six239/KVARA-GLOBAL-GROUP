# Free Video GPU system (KGG)

## Current implementation status

This feature is intentionally staged. It adds the per-user UTC quota ledger and job table, but it does **not** claim that a GPU provider is connected. Video generation remains unavailable until the free provider Space is deployed, tested, and its endpoint/authentication are configured.

## Product rules

- 300 GPU seconds per KGG user per UTC calendar day.
- Reset key is the UTC date (00:00 UTC).
- Provider capacity is independent and shared. A user's allowance is a maximum, not a guarantee of available GPU time.
- No paid provider, purchased credits, paid fallback, or automatic billing.
- If the free provider is unavailable or exhausted, reject/queue safely; never route to a paid service.

## Database

Apply the migration to the existing `AUTH_DB` database:

```sh
npx wrangler d1 migrations apply webora-auth-db --remote
```

## Provider setup still required

1. Create and test a Hugging Face ZeroGPU Space running a compatible Wan 2.2 pipeline.
2. Confirm the account's current free-tier eligibility and quota in Hugging Face settings.
3. Confirm the Space can run the chosen model within the provider's free allowance.
4. Add the Space URL and a least-privilege Hugging Face token as Worker secrets/vars only after the integration client is implemented and tested.
5. Never add tokens to Git, frontend code, issues, or chat.

Hugging Face's free compute is a provider-level shared allowance and does not become 5 minutes per KGG user. KGG's UTC reset does not reset the provider's own quota.
