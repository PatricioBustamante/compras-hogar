# Design system

Tokens, fonts, CSS components and icons for web apps. The source of the design is the [Design System](https://www.figma.com/design/4picCCbMyUPhtE3QAJ7AwK/Design-System) file in Figma, and the tokens keep the names of its variables: `color/ink-soft` is `--ds-color-ink-soft`. It works in any HTML project and does not depend on a framework or on any other folder.

## Use it in another project

1. Copy this whole folder, or just `dist/`, which has `system.css` and its fonts.
2. Link it: `<link rel="stylesheet" href="system.css">`.
3. Use the classes, which all start with `ds-`. Every component in `guide.html` comes with code to copy.

To start from a complete screen, copy `examples/template.html`.

In React, Vue or any other framework, import the same CSS and use the same classes. The files in `tokens/` follow the Design Tokens Community Group format, so tools that support it can read them.

## Adapt it to a brand

Redefine the variables in your project, after linking the system. Do not edit this folder:

```css
:root {
  --ds-color-accent: #6d28d9;
  --ds-color-accent-text: light-dark(#6d28d9, #c4b5fd);
}
```

## Light and dark

The system follows the device. To force a theme, set `<html data-theme="light">` or `<html data-theme="dark">`.

## Folders

| Folder or file | Contents |
|---|---|
| `guide.html` | Colors, type, icons and components, to open in a browser |
| `dist/system.css` | The whole system in one file, ready to use with `dist/fonts/` |
| `tokens/` | `base.json` (shared values), `light.json` and `dark.json` |
| `css/` | `base.css` (page defaults) and `components.css`. `tokens.css` is generated |
| `icons/` | SVG icons. `icon(name)` in the CSS uses one as a mask |
| `fonts/` | Fraunces, Geist and Geist Mono, reduced to Latin characters (SIL Open Font License) |
| `examples/` | Starter template |
| `src/` | Source of the guide |

## Change the system

Edit `tokens/`, `css/`, `icons/` or `src/`, bump the version in `package.json` and run `node build.js`. Do not edit `dist/`, `css/tokens.css` or `guide.html`: they are generated.

Components only use tokens named after their role, such as `ink` or `danger-text`. Do not add names or rules from a specific project here; those belong in the project that uses the system.

## Figma and code

| Figma | Code |
|---|---|
| Button, Arrow button | `ds-button`, `ds-icon-button` |
| Section label | `ds-eyebrow` |
| Text field, Text area, Select | `ds-field` with `ds-input`, and `ds-select` around a select |
| Checkbox, Radio, Choice group | `ds-checkbox`, `ds-radio`, `ds-choices` |
| Badge, Progress, Skeleton, Toast, Card | `ds-badge`, `ds-progress__*`, `ds-skeleton`, `ds-toast`, `ds-card` |
| Alert | `ds-error` |
| Modal | `ds-sheet`, and `ds-alert` for a confirmation |
| Tabs (Píldora) | `ds-tabs`, floating at the bottom |
| Not in Figma | `ds-tile`, `ds-dock`, `ds-screen` and `ds-disclosure`, made with its variables, and the icons `grid`, `list` and `more` |
| Project row | `ds-item`: line, title in Fraunces and detail in Geist Mono |

What differs from Figma, on purpose:

- `bg-translucent` has a dark value. In Figma both modes point to the light one.
- `ink-mute` uses the value of `ink-faint` in dark, and `ink-soft` inside sheets, so small text keeps a contrast of 4.5.
- Fields are at least 16 px, because iPhone zooms in on smaller ones.
- `danger-solid`, `on-danger` and `space-1h` (12 px) are not variables in Figma.

## Requirements

It uses `light-dark()`, `:has()` and `<dialog>`, available in current browsers and on iPhone since iOS 17.5.
