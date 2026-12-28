# The doorbell

GitHub calls this worker when something happens in a target, and it starts `route.yml`. Set it up once.

1. **Token.** As `software-factory-nandan`, create a [fine-grained token](https://github.com/settings/personal-access-tokens/new) for the
   repository `factory` only, with one permission: **Actions, read and write**.
2. **Worker.** With a free Cloudflare account, in this folder:

   ```sh
   npx wrangler login
   npx wrangler deploy                       # prints the worker's address
   npx wrangler secret put GITHUB_TOKEN      # paste the token
   openssl rand -hex 32                      # makes the webhook secret: copy it
   npx wrangler secret put WEBHOOK_SECRET    # paste it
   ```
3. **App.** In the settings of the GitHub App `factory-nandan`:
   - **General → Webhook:** Active, the worker's address, and the same webhook secret.
   - **Permissions & events → Subscribe to events:** Issues, Issue comment, Pull request, Pull request review, Pull request review
     comment, Check suite.

**Check it:** App settings → **Advanced** lists each call and its answer. "Started" is right. "Bad signature" means that the two
secrets differ, and "GitHub answered 401" or "403" that the token is wrong or has expired.
