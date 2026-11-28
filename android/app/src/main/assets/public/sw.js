/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "cb1d28be2c1c468ffe5fb05963c5f098"
  }, {
    "url": "pwa-512x512.png",
    "revision": "cb1d28be2c1c468ffe5fb05963c5f098"
  }, {
    "url": "pwa-192x192.png",
    "revision": "976aa82ef9a5f75910b77effceef5482"
  }, {
    "url": "index.html",
    "revision": "b06caea53d53e039a7f0abdddd9e0bc3"
  }, {
    "url": "icon.svg",
    "revision": "73612e1a4e1e5e3175c292c11066ccad"
  }, {
    "url": "capypera-logo.svg",
    "revision": "bc405989c12c4f956753733db4616471"
  }, {
    "url": "capypera-logo.png",
    "revision": "5a34b423228c6a71f9e6e0fdb343d03f"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "a3067ca4b331d175c2f5670f0c4ed2e6"
  }, {
    "url": "src/assets/images/capypera_app_icon_1795851359275.jpg",
    "revision": "1139212e373ec3cffcb5b716235d59ee"
  }, {
    "url": "src/assets/images/capybara_mascot_avatar_1795847210891.jpg",
    "revision": "15e9eaa520d1be7154f1a0aa760036f9"
  }, {
    "url": "src/assets/images/capybara_chill_banner_1795847213647.jpg",
    "revision": "26e7b052c06db59259aad3c21d22e56c"
  }, {
    "url": "assets/web-BC9Aten6.js",
    "revision": null
  }, {
    "url": "assets/rolldown-runtime-DoHqwKmD.js",
    "revision": null
  }, {
    "url": "assets/purify.es-BQJV6A36.js",
    "revision": null
  }, {
    "url": "assets/index.es-Lw7wrYx3.js",
    "revision": null
  }, {
    "url": "assets/index-BUbxdOCC.js",
    "revision": null
  }, {
    "url": "assets/index-B8ptqNYu.css",
    "revision": null
  }, {
    "url": "assets/html2canvas-CN9Cz3R7.js",
    "revision": null
  }, {
    "url": "assets/firebase-B5Zfjt89.js",
    "revision": null
  }, {
    "url": "assets/charts-DMBzhpwl.js",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261128_174112_Chrome_f63d03bf.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261128_170955_Chrome_7b4fb074.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261128_170943_Chrome_32e0aef1.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261128_163033_Chrome_ec409570.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261128_163028_Chrome_34e1b1e0.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261128_163020_Chrome_358a12ba.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261128_161901_Chrome_cece6633.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261128_161607_Chrome_564b5eb9.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261128_161323_Chrome_f76b6928.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261128_160903_Chrome_e12839b3.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261128_160531_Chrome_8e1751fd.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261128_160135_Chrome_a72a7da4.jpg",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "a3067ca4b331d175c2f5670f0c4ed2e6"
  }, {
    "url": "icon.svg",
    "revision": "73612e1a4e1e5e3175c292c11066ccad"
  }, {
    "url": "pwa-192x192.png",
    "revision": "976aa82ef9a5f75910b77effceef5482"
  }, {
    "url": "pwa-512x512.png",
    "revision": "cb1d28be2c1c468ffe5fb05963c5f098"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "cb1d28be2c1c468ffe5fb05963c5f098"
  }, {
    "url": "manifest.webmanifest",
    "revision": "e946c82bb054c107d87657450b9e6cbe"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
