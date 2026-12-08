# tools/licenses/texts

License texts of npm packages that ship without the file, for the third-party notices (`../notices.ts`). Each is named `<name>@<version>.txt` (a scope's slash as `+`) and taken unchanged from the package's repository at the tag of that version; a new version of the package needs its text again, or the build stops.

- `nipplejs@1.0.4.txt`: nipplejs's `LICENSE` (MIT) at https://github.com/yoannmoinet/nipplejs/blob/v1.0.4/LICENSE (git blob `638066254d7c6f4a60447b1827545ee457d18c91`); the npm package names MIT in its `package.json` but holds no license file.
