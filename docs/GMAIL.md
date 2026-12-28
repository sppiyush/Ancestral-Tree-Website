# Sending real emails through Gmail

On your computer, every email the site sends normally goes to a test inbox at http://localhost:8025. This setting sends them for real, from your own Gmail address. Use it to try the site with yourself and a few relatives. For the public website, use an email provider instead: see `DEPLOYMENT.md`.

## Turn it on

1. In your Google Account, turn on **2-Step Verification** under Security. App passwords need it.
2. Open <https://myaccount.google.com/apppasswords>, make one called "Bihar Family Tree" and copy its 16 letters. Some work, school and Advanced Protection accounts do not allow app passwords.
3. In the file `.env` in the project folder, fill in:

   ```
   GMAIL=on
   GMAIL_ADDRESS=your address
   GMAIL_APP_PASSWORD=the 16 letters
   ```

4. Stop the site with Ctrl+C, wait two minutes, and start it again. It should say "REAL emails are sent through Gmail".

`.env` is never saved in Git. An app password lets someone send and read your email, so do not share it or paste it into a chat. You can delete it on the same Google page at any time.

## Good to know

- People see your Gmail address as the sender, and sent codes appear in your Sent folder.
- Gmail limits how many emails you can send each day.
- Emails to made-up addresses, such as `someone@example.test`, are not sent.
- The browser tests and the sample family need the test inbox. Set `GMAIL=off` and restart the site before running them.

## If an email does not arrive

Look in the spam folder, then at the window where the site is running:

| Message | Meaning |
|---|---|
| `MailAuthenticationException` | Google refused the address or app password. Check both, or make a new app password |
| `MailSendException` | Google could not be reached, or refused the message. Check the internet connection |
