/**
 * Post render script executed by Puppeteer's evaluate method before returning
 * the rendered html page. See https://pptr.dev/api/puppeteer.page.evaluate
 * for more information.
 *
 * This file is only an example and is never loaded. The image ships no
 * `/app/scripts/postRender.js`, so by default no post render step runs.
 *
 * In order to use a post render script you have to mount your own script as
 * a Docker volume to `/app/scripts/postRender.js` location.
 * Your custom script will just have to assign the function you want to execute
 * to the `script` variable. The function may be async: its promise is awaited
 * before the html is returned.
 *
 * Example:
 * ```javascript
 *     // Adds the serialized Redux store
 *     script = function () {
 *         var preloadedState = yourReduxStore.getState();
 *         var element = document.createElement('script');
 *         element.type = 'text/javascript';
 *         element.text = 'window.__PRELOADED_STATE__ = ' + JSON.stringify(preloadedState).replace(/</g, '\\u003c');
 *
 *         document.body.prepend(element);
 *     }
 * ```
 */
