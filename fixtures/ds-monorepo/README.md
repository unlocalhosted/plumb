# ds-monorepo

A monorepo checked from its root (round 8): the root package is private, and `packages/ui` is a published design
system whose CSS goes out through a wildcard export (`"./styles/*": "./src/styles/*.css"`). The app in `apps/web`
uses none of the kit's colours; other apps do.

- Quiet: the four `--color-kit-*` tokens. They are the kit's published API, though nothing in this repo reads them.
- Caught: `--color-web-leftover`, defined by the private app and used nowhere.
