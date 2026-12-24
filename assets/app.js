import gsap from 'gsap';
import { api } from './js/core/api.js';
import { $ } from './js/core/dom.js';
import { calm, hasWebGL } from './js/core/quality.js';
import { Home } from './js/ui/home.js';
import { Editor } from './js/ui/editor.js';
import { Studio } from './js/studio.js';

const data = JSON.parse($('#data').textContent);
const toast = $('.toast');
let toastTimer = 0;

function say(message) {
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 4200);
}

async function start() {
    if (!hasWebGL()) {
        document.documentElement.classList.add('no-webgl');
        $('.curtain').remove();
        say('EditorClip needs WebGL 2. Turn on hardware acceleration, or try another browser.');
        clearTimeout(toastTimer); // This one stays.
        return;
    }
    const studio = new Studio($('#scene'));
    studio.on('say', say);
    const home = new Home($('#home'), studio, data);
    const editor = new Editor($('#editor'), studio);
    if (document.documentElement.hasAttribute('data-debug')) {
        window.__editorclip = { studio, home, editor };
    }

    /** Opens a project in the editor. The room dims and the camera walks in; the scene never reloads. */
    async function open(project, push = true) {
        push && history.pushState({ id: project.id }, '', `/edit/${project.id}`);
        document.title = `${project.name} | EditorClip`;
        home.hide();
        studio.store.open(project);
        editor.show(calm() ? 0 : 1.5);
        scrollTo(0, 0);
    }

    async function create(source) {
        try {
            await open(await api.create(source));
        } catch (error) {
            say(error.message);
        }
    }

    async function goHome(push = true) {
        await editor.hide();
        push && history.pushState({}, '', '/');
        document.title = 'EditorClip, the video editor you can pick up';
        home.show();
        api.list().then((projects) => home.setVideos(projects)).catch(() => {});
    }

    home.on('create', create);
    home.on('open', (project) => open(project));
    editor.on('home', () => goHome());
    addEventListener('popstate', async () => {
        const id = location.pathname.match(/^\/edit\/([a-f0-9]{12})$/)?.[1];
        if (id) {
            await api.show(id).then((project) => open(project, false)).catch((error) => { say(error.message); goHome(); });
        } else if (studio.editing) {
            goHome(false);
        }
    });

    await studio.ready();
    if (data.project) {
        studio.store.open(data.project);
        editor.show(0);
    } else {
        home.show(true);
    }
    gsap.to('.curtain', { autoAlpha: 0, duration: 0.6, delay: 0.25, onComplete: () => $('.curtain').remove() });
}

start().catch((error) => {
    console.error(error);
    $('.curtain')?.remove();
    say('The 3D desk could not start. Reload the page to try again.');
});
