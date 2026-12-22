# Security

Pursey handles bank statements, so this page says plainly how it protects them and where it doesn't.

## How it works

- Pursey is a static web app. There is no backend, so there is no server-side database to breach.
- PDFs are parsed on the device with PDF.js.
- Data is stored in IndexedDB. Look settings are in localStorage.
- The backup is one JSON file in the user's Google Drive `appDataFolder`, using the `drive.appdata` scope only.
- A Content Security Policy limits scripts to the app's own files and Google Identity Services, and connections to the app itself and Google.

## Known limits

- **Data on the device is not encrypted by the app.** Someone with the unlocked phone, or malware on it, can read it.
- **The Drive backup and saved backup files are not encrypted by the app.** Google encrypts Drive at rest but holds the keys. Anyone with a saved file can read it.
- **Storage is shared by origin.** Other pages on the same origin could read the data, so Pursey should be hosted on an origin of its own.
- **Google login uses the OAuth implicit flow.** Google's authorization code flow for web apps needs a client secret, which needs a server. To limit the risk, the token has one narrow scope, expires in about an hour, is held in memory only, is removed from the address at once, and is accepted only with a matching `state` value.
- **You trust whoever hosts the app.** A changed copy could behave differently. You can build and host it yourself.

## Reporting a problem

Please don't put the details of a serious problem in a public issue. Open an issue saying that you have found one, and I'll arrange a private way to talk. Never send real statements or bank details.
