# EditorClip

**A video editor you can pick up.** EditorClip turns the timeline into a physical 3D desk: clips are blocks you slide, trim and cut, colour is graded with trackballs, and the finished film is saved as an MP4 without leaving the browser.

![EditorClip home page: a 3D monitor, timeline desk and control surface](docs/screenshots/home.jpg)

## Table of Contents

[Project Name](#project-name) · [Overview](#overview) · [Project Objectives](#project-objectives) · [Features](#features) · [Technologies Used](#technologies-used) · [UI/UX Design](#uiux-design) · [Project Architecture](#project-architecture) · [Installation](#installation) · [Getting Started](#getting-started) · [Project Structure](#project-structure) · [Configuration](#configuration) · [Screenshots & Preview](#screenshots--preview) · [Video Presentation](#video-presentation) · [Performance & Optimization](#performance--optimization) · [Responsive Design](#responsive-design) · [Security](#security) · [Future Improvements](#future-improvements) · [Author](#author) · [License](#license)

## Project Name

**EditorClip**: an immersive 3D video editor built with Symfony, Three.js and GSAP.

## Overview

Most browser editors place a flat timeline under a flat preview. EditorClip places both in one real-time 3D scene: a monitor, a five-lane timeline desk, a control surface with three trackballs and a jog wheel, a clapperboard and a pair of headphones.

The same scene serves the whole application. On the home page, scrolling walks the camera around a live demo project that visitors can cut and grade straight away. Opening a video dims the room and moves the camera to the working position, with no page reload in between.

The concept takes visual inspiration from Clipchamp. The code, 3D models, illustrations, music and interface are original, and the project is not affiliated with Clipchamp or Microsoft.

## Project Objectives

- Make video editing feel tangible, with direct manipulation of 3D objects.
- Deliver a working editor rather than a visual mock-up: every edit is saved, can be undone and can be exported.
- Keep personal media private by processing it entirely in the browser.
- Keep the 3D experience fluid on desktop, tablet and mobile.
- Keep the codebase modular, readable and free of a Node.js build step.

## Features

### Editing

| Feature | Details |
| --- | --- |
| 3D timeline | Five lanes: Text, Overlay, Video, Music and Sound |
| Direct manipulation | Drag to move, pull the edges to trim, click with the razor to cut, with snapping to clips and the playhead |
| Control surface | Trackballs for light, colour and warmth, a play key and a jog wheel |
| Clip settings | Look, colour, volume, fades, size, rotation, opacity, position, fit, mirror, speed (0.5× to 4×) and timing |
| Titles | Eight animated text styles, positioned by dragging them on the monitor |
| Transitions | Dissolve, Dip to black, Wipe, Slide, Iris and Zoom |
| Captions | Splits a pasted script into short lines, timed by reading speed |
| History | Undo and redo, with a complete drag counted as one step |
| Formats | 16:9, 9:16, 1:1 and 4:5, switchable at any time |

### Media

- **Your files:** import video, audio and images with the file picker or by drag and drop (up to 600 MB; audio and video up to 20 minutes).
- **Recording:** capture the screen, the camera or a voice-over.
- **Built-in library:** ten animated scenes and five overlays drawn in code, plus four music tracks and six sound effects synthesised in the browser.
- **Templates:** six complete, editable projects.

### Saving and exporting

- Automatic saving, with projects listed on the home page to open, duplicate or delete.
- MP4 export at 480p, 720p or 1080p, at 24, 30 or 60 frames per second, with no watermark.

## Technologies Used

| Area | Technology | Version |
| --- | --- | --- |
| Backend | PHP | 8.2 or later |
| Framework | Symfony | 7.4 |
| Templates | Twig | 3 |
| Assets | Symfony AssetMapper and import maps | 7.4 |
| 3D rendering | Three.js (WebGL 2) | 0.187.0 |
| Animation | GSAP | 3.15.1 |
| Smooth scrolling | Lenis | 1.3.29 |
| MP4 writing | Mediabunny, on top of WebCodecs | 1.66.8 |
| Browser APIs | Canvas 2D, Web Audio, IndexedDB, MediaRecorder | n/a |
| Tests | PHPUnit | 11.5 |

Third-party libraries and fonts keep their own licences. Font licences are listed in [`assets/fonts/LICENSES.txt`](assets/fonts/LICENSES.txt).

## UI/UX Design

- **One continuous space.** The camera links the home page and the editor, so users always know where they are.
- **Objects explain themselves.** Each lane has its own colour, sound stands up as bars on its clip, and white grips show where a clip can be trimmed.
- **Two moods.** A bright violet studio introduces the product; a dark room keeps attention on the picture while editing.
- **Three camera views.** Desk for everyday work, Timeline for precise cuts and Console for colour.
- **Alternatives to dragging.** Clips can also be selected from a list and adjusted with sliders, number fields and keyboard shortcuts.
- **Typography.** Familjen Grotesk for headings and Figtree for the interface.
- **Considerate behaviour.** Reduced-motion preferences are respected, sound stays off until requested, and errors are explained in plain language.

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play or pause |
| `S` | Split at the playhead |
| `B` | Razor on or off |
| `Delete` | Delete the selected clip |
| `Ctrl` + `Z` / `Ctrl` + `Y` | Undo / redo |
| `Ctrl` + `D` | Duplicate the selected clip |
| `←` / `→` | Move by one frame (with `Shift`: one second) |
| `Alt` + `←` / `→` | Nudge the selected clip |
| `+` / `-` / `0` | Zoom in, zoom out, fit |
| `1` / `2` / `3` | Desk, Timeline or Console view |
| `?` | Show the shortcuts |

On macOS, use `Cmd` instead of `Ctrl`.

## Project Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI[Interface<br>home, library, settings] --> Store[Project store<br>undo and redo]
        Hands[3D interactions] --> Store
        Store --> Scene[Three.js scene]
        Store --> Compositor[Picture compositor]
        Compositor --> Scene
        Compositor --> Export[MP4 export]
        Mixer[Audio mixer] --> Export
        Media[(IndexedDB<br>imported files)] --> Compositor
        Media --> Mixer
    end
    Store -->|project JSON| API[Symfony API]
    API --> Schema[Validation]
    Schema --> Files[(JSON files<br>one folder per visitor)]
```

- **One source of truth.** The scene, the settings panel and the export all read the same project document.
- **One compositor.** The preview, thumbnails and export share the drawing code, so the exported film follows the same rules as the preview.
- **Thin server.** Symfony renders the page and validates and stores projects. No database is required.

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/` | Home page |
| `GET` | `/edit/{id}` | Editor, opened on a saved project |
| `GET` | `/api/projects` | List the visitor's projects |
| `POST` | `/api/projects` | Create a project, empty or from a template |
| `GET` | `/api/projects/{id}` | Read a project |
| `PUT` | `/api/projects/{id}` | Save a project |
| `DELETE` | `/api/projects/{id}` | Delete a project |

## Installation

**Requirements:** PHP 8.2 or later with the `ctype` and `iconv` extensions, and [Composer](https://getcomposer.org). Node.js is not needed to run the project.

From the project folder:

```bash
composer install
```

This installs the PHP packages and downloads the JavaScript libraries listed in `importmap.php`. If those libraries are missing, fetch them again with:

```bash
php bin/console importmap:install
```

## Getting Started

Start the development server:

```bash
php -S 127.0.0.1:5260 -t public config/dev-router.php
```

Then open <http://127.0.0.1:5260>. The first request is slower while Symfony builds its cache. If the Zend OPcache extension is available, enabling it makes development noticeably faster:

```bash
php -d zend_extension=opcache -S 127.0.0.1:5260 -t public config/dev-router.php
```

Make a first video:

1. Choose **Create a video**, or open a template.
2. Add clips from **Footage**, or import your own under **Your files**.
3. Arrange, trim and cut them on the desk.
4. Choose **Export** and save the MP4.

Run the tests:

```bash
php vendor/bin/phpunit
```

Prepare a production release, after setting `APP_ENV=prod` and `APP_SECRET` (see [Configuration](#configuration)):

```bash
composer install --no-dev --optimize-autoloader
php bin/console asset-map:compile
```

Point the web server at `public/` and serve the site over HTTPS. Browsers only allow recording and video encoding on secure addresses, with `localhost` as the exception.

> `asset-map:compile` writes to `public/assets/`. Delete that folder before returning to development, otherwise changes in `assets/` will not appear.

## Project Structure

```text
editorclip/
├── assets/
│   ├── app.js              Start-up and navigation
│   ├── js/
│   │   ├── studio.js       Connects the scene, the project and the player
│   │   ├── core/           Project operations, undo history, API client, device quality
│   │   ├── engine/         Footage, text, transitions, music, playback, export
│   │   ├── scene/          3D models, cameras, lighting and pointer interactions
│   │   └── ui/             Home page, library, settings, recorder, export dialog
│   ├── styles/             Base, home and editor styles
│   ├── fonts/              Self-hosted fonts and their licences
│   └── images/
├── config/                 Symfony configuration and development router
├── data/templates.json     The six starter projects
├── docs/screenshots/
├── public/index.php        Front controller
├── src/
│   ├── Controller/         Page and API controllers
│   ├── EventListener/      Security headers
│   ├── Http/               Visitor workspace and CSP nonce
│   ├── Project/            Validation, storage and templates
│   └── Twig/
├── templates/
├── tests/                  Validation, API and page tests
├── tools/templates.mjs     Regenerates data/templates.json (optional, needs Node.js)
└── importmap.php           JavaScript dependencies
```

## Configuration

Set environment values in `.env.local`, which is not committed:

```dotenv
APP_ENV=prod
APP_SECRET=replace-with-a-long-random-value
```

| Setting | Location | Default |
| --- | --- | --- |
| Environment | `APP_ENV` | `dev` |
| Application secret | `APP_SECRET` | empty |
| Project storage | `src/Project/ProjectStore.php` | `var/workspaces/{environment}` |
| Projects per visitor | `src/Project/ProjectStore.php` | 60 |
| Clips per project | `src/Project/ProjectSchema.php` | 300 |
| Rendering quality | `assets/js/core/quality.js` | Chosen per device |
| Camera positions | `assets/js/scene/views.js` | Separate wide and tall sets |

The web server needs write access to `var/`. Back up `var/workspaces/` to keep visitors' projects.

## Screenshots & Preview

| Colour grading on the home page | Sound on the timeline |
| --- | --- |
| ![Home page section with trackballs and looks](docs/screenshots/home-colour.jpg) | ![Home page section with raised sound bars](docs/screenshots/home-sound.jpg) |

| Editor | Timeline view |
| --- | --- |
| ![The editor with library, monitor and timeline](docs/screenshots/editor.jpg) | ![The timeline seen from above](docs/screenshots/timeline.jpg) |

| Templates | Export |
| --- | --- |
| ![The six starter templates](docs/screenshots/templates.jpg) | ![Export options for quality and motion](docs/screenshots/export.jpg) |

| Mobile home | Mobile editor |
| --- | --- |
| <img src="docs/screenshots/mobile-home.jpg" alt="Home page at phone size" width="280"> | <img src="docs/screenshots/mobile-editor.jpg" alt="Editor at phone size" width="280"> |

## Video Presentation

A video presentation has not been recorded yet. Until then, the screenshots above show the main screens, and the interactive demo on the home page can be explored by running the project locally.

## Performance & Optimization

- **Rendering on demand:** frames are drawn only when something changes, and the scene pauses when page content covers it.
- **Adaptive resolution:** settings start from the device's capabilities, and the resolution drops when frames arrive late.
- **Light geometry:** models are built in code, and sound bars are instanced, so no 3D model files are downloaded.
- **Economical previews:** the monitor picture refreshes at about 30 frames per second, independently of the camera.
- **Generated media:** built-in footage and music are code rather than video and audio downloads.
- **Deferred loading:** the MP4 library is loaded only when an export begins.
- **Versioned assets:** production files have content-based names, ready for long-term caching.

## Responsive Design

| Screen | Layout |
| --- | --- |
| Desktop | Library and settings on either side of the monitor, desk below |
| Tablet | The same layout with narrower panels |
| Mobile (up to 860 px) | Bottom navigation, panels as sheets, and a shorter desk with its own camera positions |

Touch input supports tapping, dragging, trimming and pinching to zoom. The layouts were checked in Chrome at 1440 × 900, 1024 × 768 and an emulated 390 × 844 phone screen. Physical phones, Safari and Firefox have not been tested yet.

**Browser support:** WebGL 2 is required, and exporting requires WebCodecs. In browsers without canvas filters, looks use a simplified colour tint.

## Security

- Imported and recorded media is never uploaded. Only the project document is sent to the server.
- Each browser has a random workspace identifier in an `HttpOnly`, `SameSite=Lax` cookie, marked `Secure` over HTTPS.
- Every saved project is validated: unknown fields are removed, numbers are limited to safe ranges and invalid clips are refused.
- Write requests need a custom header that other websites cannot send, which protects against cross-site request forgery.
- A strict Content Security Policy allows first-party resources only, with a nonce for inline scripts. Framing by other sites is blocked.
- Camera, microphone and screen capture are limited to this site and always need the visitor's permission.

There are no user accounts. Access to a project depends on its browser cookie, so clearing cookies removes access to saved projects.

## Future Improvements

- User accounts and access from several devices
- Automatic captions from speech
- Pitch-preserving speed changes
- Keyframes for position, size and opacity
- Testing on physical phones, Safari and Firefox
- Automated browser tests in the repository
- Automatic removal of abandoned workspaces

## Author

Dhia Eddine Saied - Full Stack Developer and UI/UX Designer

* GitHub: [@dhiasaied](https://github.com/dhiasaied)
* LinkedIn: [saied-dhia](https://www.linkedin.com/in/saied-dhia)
* TikTok: [@devdhia](https://www.tiktok.com/@devdhia)

## License

© Dhia Eddine Saied — All Rights Reserved.
