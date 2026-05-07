# 🍪 Cookie Manager

Universal cookie manager extension for **Chrome** and **Firefox**. View, edit, add, delete, export and import cookies — one-click cookie control for any website.

Works on **Windows**, **macOS** and **Linux**.

## Features

- ✅ View all cookies for the current site
- ✅ Search by name and value
- ✅ Add new cookies
- ✅ Edit existing cookies
- ✅ Delete individual cookies
- ✅ Delete all cookies at once
- ✅ Export cookies to JSON
- ✅ Import cookies from JSON
- ✅ Secure / HttpOnly / Path / Domain / Expiration support
- ✅ Firefox Total Cookie Protection (`firstPartyDomain`) support

## Install — Chrome / Edge / Brave / Chromium

### Linux / macOS / Windows

1. Open `chrome://extensions/` (or `edge://extensions/` for Edge)
2. Enable **Developer mode** (toggle top-right)
3. Click **Load unpacked**
4. Select the `chrome/` folder from this repo

## Install — Firefox

### Linux / macOS / Windows

1. Open `about:debugging#/runtime/this-firefox`
2. Click **Load Temporary Add-on…**
3. Select the `firefox/manifest.json` file

> ⚠️ Temporary add-ons are removed when Firefox closes. For permanent installation, sign the extension at [addons.mozilla.org/developers](https://addons.mozilla.org/developers/).

## Usage

1. Navigate to any website
2. Click the Cookie Manager icon in your browser toolbar
3. View, search, add, edit, or delete cookies

- **Click a cookie** → edit it
- **Export** → copy all cookies as JSON
- **Import** → paste JSON to add cookies
- **Delete All** → remove all cookies for the current domain

## JSON Format

Export/import uses this format:

```json
[
  {
    "name": "sessionid",
    "value": "abc123",
    "domain": ".example.com",
    "path": "/",
    "secure": true,
    "httpOnly": true,
    "expirationDate": 1809693208.464,
    "firstPartyDomain": "example.com"
  }
]
```

> `firstPartyDomain` is used by Firefox. Chrome ignores this field safely.

## Repository Structure

```
cookie-manager-extension/
├── chrome/
│   ├── manifest.json    # Manifest V3
│   ├── popup.html
│   ├── popup.js
│   └── icons/
├── firefox/
│   ├── manifest.json    # Manifest V2 + browser_specific_settings
│   ├── popup.html
│   ├── popup.js
│   └── icons/
├── README.md
└── LICENSE
```

## Key Differences Between Versions

| | Chrome | Firefox |
|---|---|---|
| Manifest | V3 | V2 |
| Action key | `action` | `browser_action` |
| API | `chrome.*` | `browser.*` |
| Host permissions | `host_permissions` | `permissions` with `<all_urls>` |
| Cookie isolation | — | `firstPartyDomain` (Total Cookie Protection) |
| Permanent install | Unpacked (dev mode) | Temporary (or signed AMO) |

## License

MIT