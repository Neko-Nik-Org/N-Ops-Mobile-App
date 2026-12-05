# N-Ops Mobile App

Mobile app (iOS and Android, phone and tablet) for [N-Ops](https://nops.app), the open-source infrastructure control plane by Neko Nik, in partnership with YSPL.

**Documentation: [docs.nops.app/mobile](https://docs.nops.app/mobile)** · [Link your phone](https://docs.nops.app/mobile/link-your-phone) · [App lock](https://docs.nops.app/mobile/app-lock) · [Project status](https://docs.nops.app/get-started/status)

Linking a phone, the app lock and the Vault (projects and variables) work with the
[Main API](https://github.com/Neko-Nik-Org/N-Ops-Main-API). Other pages are still waiting on the backend
or are planned.

## Tech stack

React Native 0.88 · React 19 · TypeScript · React Navigation (native stack, drawer) ·
Reanimated · Vision Camera · Jest

## Quick start

Requirements: Node.js 22.11+, npm, and the
[React Native environment](https://reactnative.dev/docs/set-up-your-environment) for your platform.
You also need a running [N-Ops Main API](https://github.com/Neko-Nik-Org/N-Ops-Main-API) to link to.

```bash
git clone https://github.com/Neko-Nik-Org/N-Ops-Mobile-App.git
cd N-Ops-Mobile-App
npm install
cd ios && bundle install && bundle exec pod install && cd ..   # iOS only
npm start          # Metro
npm run ios        # or: npm run android
```

| Script              | What it does               |
| ------------------- | -------------------------- |
| `npm start`         | Start Metro                |
| `npm run ios`       | Build and run on iOS       |
| `npm run android`   | Build and run on Android   |
| `npm run lint`      | ESLint                     |
| `npm run typecheck` | Type-check                 |
| `npm test`          | Jest                       |

To link a phone, open **Account › Devices** in the Admin UI and scan the QR code (or type the user
ID and one-time code). See [Link your phone](https://docs.nops.app/mobile/link-your-phone).

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and the
[Code of Conduct](CODE_OF_CONDUCT.md). Report security issues privately, as described in
[SECURITY.md](SECURITY.md).

## Links

| | |
| --- | --- |
| **Documentation** | [Home](https://docs.nops.app) · [Get started](https://docs.nops.app/get-started) · [Quickstart](https://docs.nops.app/get-started/quickstart) · [Project status](https://docs.nops.app/get-started/status) · [Architecture](https://docs.nops.app/get-started/concepts/architecture) · [Guides](https://docs.nops.app/guides) · [Self-hosting](https://docs.nops.app/self-hosting) · [Agent](https://docs.nops.app/agent) · [API](https://docs.nops.app/api) · [Mobile](https://docs.nops.app/mobile) · [Security](https://docs.nops.app/security) · [Contributing](https://docs.nops.app/contributing) · [Changelog](https://docs.nops.app/changelog) |
| **Repositories** | [Main API](https://github.com/Neko-Nik-Org/N-Ops-Main-API) · [Admin UI](https://github.com/Neko-Nik-Org/N-Ops-Admin-UI) · [Mobile App](https://github.com/Neko-Nik-Org/N-Ops-Mobile-App) · [Agent](https://github.com/Neko-Nik-Org/N-Ops-Agent) · [Docs](https://github.com/Neko-Nik-Org/N-Ops-Docs) · [Website](https://github.com/Neko-Nik-Org/N-Ops-WebSite) · [PLD Cron](https://github.com/Neko-Nik-Org/N-Ops-PLD-Cron) · [Organization](https://github.com/Neko-Nik-Org) |
| **Docker images** | [Main API](https://hub.docker.com/r/neko7nik/n-ops-main-api) · [Admin UI](https://hub.docker.com/r/neko7nik/n-ops-admin-ui) · [PLD Cron](https://hub.docker.com/r/neko7nik/n-ops-pld-cron) |
| **Website** | [nops.app](https://nops.app) · [Pricing](https://nops.app/pricing) · [Roadmap](https://nops.app/roadmap) · [FAQ](https://nops.app/faq) · [Waitlist](https://nops.app/waitlist) · [Press](https://nops.app/press) · [YouTube](https://www.youtube.com/watch?v=ljCA4-unSYY) |
| **Help** | [Contact](https://nops.app/contact) · [Feedback](https://nops.app/feedback) · [Issues](https://github.com/Neko-Nik-Org/N-Ops-Main-API/issues) · [Releases](https://github.com/Neko-Nik-Org/N-Ops-Main-API/releases) · [Report a vulnerability](https://nops.app/security) |
| **Support the project** | [GitHub Sponsors](https://github.com/sponsors/Neko-Nik) · [Buy Me a Coffee](https://buymeacoffee.com/nekonik) · [PayPal](https://paypal.me/tnr777) |
| **Legal** | [Privacy](https://nops.app/privacy) · [Terms](https://nops.app/terms) · [GPL v3.0](https://nops.app/gpl) |
| **Company** | [Neko Nik](https://nekonik.org) · [YSPL](https://www.yukthi.com) |

## License

[GNU General Public License v3.0](LICENSE). Every source file carries the license header.
