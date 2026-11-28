/*! okAccess 1.2.0 - self-hosted accessibility preferences panel. No dependencies, one file, no network calls.
 * https://github.com/overallmedia/okAccess - MIT License
 *
 * Embed (anywhere, ideally in <head>):
 *   <script async src="/okaccess/okaccess.js"></script>
 *
 * Optional data-* attributes on the script tag:
 *   data-lang       it | en | fr | de | es            (default: <html lang>)
 *   data-position   bottom-left | bottom-right | top-left | top-right   (default: bottom-left)
 *   data-accent     panel accent colour               (default: #1a4fd6)
 *   data-accent-text  colour of icons and text on the accent, for a light accent   (default: #fff)
 *   data-launcher   "tab" = a small tab flush to the side edge instead of the round button;
 *                   "none" = no launcher: open the panel from any [data-okaccess-open] element
 *   data-icons      extra selector of icon-font elements that must keep their font and spacing
 *   data-media      extra selector of elements showing photos as CSS backgrounds (kept true in dark theme)
 *   data-storage    localStorage key                   (default: okaccess)
 *
 * Host hooks: CSS variables --okaccess-x / --okaccess-y (launcher distance from the side / from the
 * top or bottom edge; the panel keeps its own place), window.okAccess
 * (open, close, toggle, set, reset, state), events "okaccess:open" and "okaccess:change" on document
 * (detail: {option, value, state}) - the hook for your own first-party analytics, if you want any.
 *
 * It only changes presentation. It never touches ARIA, never detects assistive technology.
 */
(function (w, d) {
    'use strict';
    if (w.okAccess) {
        return;
    }

    var cfg = (d.currentScript && d.currentScript.dataset) || {};
    var root = d.documentElement;
    var KEY = cfg.storage || 'okaccess';
    var ATTR = 'data-okaccess';
    var SCALES = [1, 1.15, 1.3, 1.5, 1.75, 2];
    var COLORS = ['contrast', 'dark', 'gray'];
    var TOGGLES = ['spacing', 'font', 'links', 'motion', 'cursor', 'guide'];
    var PX = /^(-?[\d.]+)px$/;
    var CONTROLS = /(^|[^\w-])(input|select|textarea|button)(?![\w-])|form-control|(^|[^\w-])\.btn(?![\w-])/i;
    var finePointer = !!w.matchMedia && w.matchMedia('(hover:hover) and (pointer:fine)').matches;
    var state = load();
    var CLICK = 'data-okaccess-click';
    var NATIVE = 'a,button,input,select,textarea,label,summary,[role=button],[role=link]';
    var PICTURE = 'img,svg,picture';
    var host, shadow, launcher, panel, guideBar, observer, hoverOn, hoverOff, fxOff = false, lottieTries = 0;

    // ---------------------------------------------------------------- state

    function load() {
        var s = {};
        try {
            s = JSON.parse(w.localStorage.getItem(KEY)) || {};
        } catch (e) {}
        // The OS preference is the default until the visitor decides otherwise.
        if (s.motion == null && w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            s.motion = 1;
        }
        return s;
    }

    function save() {
        try {
            w.localStorage.setItem(KEY, JSON.stringify(state));
        } catch (e) {}
    }

    function set(key, value) {
        if (COLORS.indexOf(key) > -1) {
            state.color = value ? key : '';
        } else if (key === 'text') {
            state.text = Math.max(0, Math.min(SCALES.length - 1, value | 0));
        } else {
            state[key] = value ? 1 : 0;
        }
        save();
        apply();
        emit('change', key, key === 'text' ? state.text : isOn(key));
    }

    // What the visitor did, for the host page: {option, value, state}. Never fired for defaults applied at load.
    function emit(name, option, value) {
        d.dispatchEvent(new CustomEvent('okaccess:' + name, {detail: {option: option, value: value, state: JSON.parse(JSON.stringify(state))}}));
    }

    function reset() {
        try {
            w.localStorage.removeItem(KEY);
        } catch (e) {}
        state = load();
        apply();
        emit('change', 'reset', true);
    }

    function isOn(key) {
        return COLORS.indexOf(key) > -1 ? state.color === key : !!state[key];
    }

    // ---------------------------------------------------------------- page adjustments

    function apply() {
        var scale = SCALES[state.text | 0] || 1;
        var tokens = TOGGLES.filter(isOn);
        if (state.color) {
            tokens.push(state.color);
        }
        if (tokens.length) {
            pageCss();
            root.setAttribute(ATTR, tokens.join(' '));
        } else {
            root.removeAttribute(ATTR);
        }

        if (scale > 1) {
            root.style.setProperty('--okaccess-scale', scale);
        } else {
            root.style.removeProperty('--okaccess-scale');
        }
        scaleText(scale > 1);
        var marking = isOn('links') || isOn('cursor');
        if (marking && d.body) {
            hoverRules();
            markClickable(d.body);
        }
        watch(marking || scale > 1);

        // jQuery animations are JS-driven: CSS cannot stop them.
        if (w.jQuery && w.jQuery.fx && (state.motion || fxOff)) {
            w.jQuery.fx.off = fxOff = !!state.motion;
        }
        if (state.motion) {
            each(d.querySelectorAll('video'), function (video) {
                if (video.autoplay && !video.paused) {
                    video.pause();
                }
            });
        }
        lottieTries = 10;
        lottie();

        guide(isOn('guide') && finePointer);
        if (launcher) {
            launcher.lastChild.hidden = !(tokens.length || scale > 1);
        }
        if (panel) {
            syncPanel();
        }
    }

    // Lottie players draw on a canvas from JS: no CSS rule reaches them.
    function lottie() {
        var pending = false;
        each(d.querySelectorAll('dotlottie-wc,dotlottie-player,lottie-player'), function (element) {
            var player = element.dotLottie || (element.pause && element);
            if (!player) {
                pending = true; // the player is created after its engine has loaded
                return;
            }
            try {
                if (!element.okaccess) {
                    element.okaccess = 1;
                    player.addEventListener('play', function () {
                        if (state.motion) {
                            player.pause();
                        }
                    });
                }
                if (state.motion) {
                    player.pause();
                    element.okaccess = 2;
                } else if (element.okaccess === 2) {
                    element.okaccess = 1;
                    player.play();
                }
            } catch (e) {}
        });
        if (pending && state.motion && lottieTries-- > 0) {
            setTimeout(lottie, 500);
        }
    }

    function pageCss() {
        if (d.getElementById('okaccess-css')) {
            return;
        }
        // Two ID-level :not() so that a host theme full of !important class chains still loses.
        var on = function (token) {
            return 'html[' + ATTR + '~=' + token + ']:not(#_):not(#_)';
        };
        var icons = ':not(i):not([class*="fa-"]):not([class^="icon-"]):not([class*=" icon-"])' +
                (cfg.icons ? ':not(' + cfg.icons + ')' : '');
        // Only video and map frames are turned back: a payment form or a document in a frame is often
        // transparent, and turning it back would leave its dark text on the darkened page.
        var media = 'img,video,picture,canvas,iframe[src*="youtube"],iframe[src*="youtu.be"],iframe[src*="vimeo"],iframe[src*="/maps"],' +
                '[style*="background-image"]' + (cfg.media ? ',' + cfg.media : '');
        var clickable = 'a,button,[role=button],[role=link],input[type=submit],input[type=button],summary';
        var selected = '.active,.selected,[aria-selected=true],[aria-pressed=true],[aria-current],[aria-checked=true]';
        var invert = 'filter:invert(1) hue-rotate(180deg)!important';
        var arrow = function (fill) {
            return 'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'48\' height=\'48\' viewBox=\'0 0 24 24\'%3E' +
                    '%3Cpath d=\'M4 2l15 11h-7.5l4 8-3 1.5-4-8L4 19z\' fill=\'%23' + fill + '\' stroke=\'%23' +
                    (fill === '000' ? 'fff' : '000') + '\' stroke-width=\'1.5\'/%3E%3C/svg%3E") 8 4';
        };
        var css =
                // WCAG 1.4.12 values
                on('spacing') + ' body *' + icons + '{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}' +
                on('font') + ' body *' + icons + '{font-family:Verdana,Tahoma,"DejaVu Sans",Arial,sans-serif!important}' +
                // "a *" too: an underline does not reach table-cell or inline-block children by itself.
                on('links') + ' :is(a:not([' + CLICK + ']),a:not([' + CLICK + ']) *:not(i)){text-decoration:underline!important;text-decoration-thickness:.12em!important}' +
                // Links are often whole cards or logos: underline them, outline only real buttons.
                // Black ring with a white halo: it shows on any background, whatever the element's own colour.
                on('links') + ' :is(button,[role=button],input[type=submit],input[type=button],[' + CLICK + ']){outline:2px solid #000!important;outline-offset:2px!important;box-shadow:0 0 0 2px #fff!important}' +
                on('links') + ' :focus-visible{outline:3px solid #000!important;outline-offset:2px!important;box-shadow:0 0 0 6px #ffd400!important}' +
                // A tiny duration instead of "none": transitionend / animationend listeners still fire.
                on('motion') + ' *,' + on('motion') + ' *::before,' + on('motion') + ' *::after{animation-duration:.001ms!important;' +
                'animation-iteration-count:1!important;transition-duration:.001ms!important;scroll-behavior:auto!important}' +
                on('cursor') + ' *{cursor:' + arrow('000') + ',auto!important}' +
                on('cursor') + ' :is(' + clickable + ',label,select,[onclick],[' + CLICK + ']),' + on('cursor') + ' :is(a,button,[' + CLICK + ']) *{cursor:' + arrow('ffd400') + ',pointer!important}' +
                // A filter on the root element keeps position:fixed descendants anchored to the viewport.
                on('gray') + '{filter:grayscale(1)!important}' +
                on('dark') + '{' + invert + ';background-color:#fff}' +
                on('dark') + ' :is(' + media + '){' + invert + '}' +
                // Forced colours. Empty elements keep their paint (bars, dots, overlays, swatches).
                on('contrast') + ' body *:not(img):not(svg):not(svg *):not(video){color:#000!important;text-shadow:none!important}' +
                on('contrast') + ' body *:not(img):not(svg):not(svg *):not(video):not(:empty),' + on('contrast') + ' body :is(input,select,textarea){' +
                'background-color:#fff!important;border-color:#000!important}' +
                on('contrast') + ' body :is(a,a *){color:#0000c8!important;text-decoration:underline!important}' +
                on('contrast') + ' body :is(button,[role=button],input,select,textarea){border:2px solid #000!important}' +
                // What is chosen must stay evident once colours are flattened.
                on('contrast') + ' body :is(' + selected + '),' + on('contrast') + ' body :is(' + selected + ') *{color:#fff!important}' +
                on('contrast') + ' body :is(' + selected + '),' + on('contrast') + ' body :is(' + selected + ') *:not(:empty){background-color:#000!important}' +
                on('contrast') + ' body :is(' + selected + ') :is(input,select,textarea){color:#000!important}';
        var style = d.createElement('style');
        style.id = 'okaccess-css';
        style.textContent = css;
        d.head.appendChild(style);
    }

    // Sites sized in px do not follow the root font-size: every font-size / line-height declaration of
    // the readable stylesheets is re-emitted in the same order (the cascade is unchanged), px ones scaled.
    function scaleText(active) {
        var style = d.getElementById('okaccess-scale');
        if (!active) {
            if (style) {
                style.remove();
            }
            return;
        }
        var scaled = function (value) {
            return value.replace(PX, 'calc($1px*var(--okaccess-scale,1))');
        };
        var declaration = function (rule, property) {
            var value = rule.style.getPropertyValue(property);
            return value ? property + ':' + scaled(value) + (rule.style.getPropertyPriority(property) ? '!important' : '') + ';' : '';
        };
        // The root size is what everything sized by inheritance, rem or % hangs from: a root rule that is
        // not in px (100%, 62.5%, clamp(), vw) is scaled too, under the same selector so it keeps its rank.
        var rootSize = function (rule) {
            var value = rule.style.getPropertyValue('font-size');
            if (!value || PX.test(value) || !/\d/.test(value)) {
                return '';
            }
            var selectors = rule.selectorText.split(',').filter(function (selector) {
                try {
                    return root.matches(selector);
                } catch (e) {
                    return false;
                }
            });
            return selectors.length ? selectors.join(',') + '{font-size:calc((' + value + ')*var(--okaccess-scale,1))' +
                    (rule.style.getPropertyPriority('font-size') ? '!important' : '') + '}' : '';
        };
        var walk = function (rules) {
            var out = '';
            for (var i = 0; i < rules.length; i++) {
                var rule = rules[i];
                if (rule.styleSheet) {
                    try {
                        out += walk(rule.styleSheet.cssRules);
                    } catch (e) {}
                } else if (rule.selectorText && rule.style) {
                    // Form controls with a fixed height would clip the larger text: their height grows too.
                    var declarations = declaration(rule, 'font-size') + declaration(rule, 'line-height') +
                            (CONTROLS.test(rule.selectorText) ? declaration(rule, 'height') : '');
                    if (declarations) {
                        out += rule.selectorText + '{' + declarations + '}' + rootSize(rule);
                    }
                } else if (rule.cssRules && rule.conditionText) {
                    var inner = walk(rule.cssRules);
                    if (inner) {
                        out += (rule.media ? '@media ' : '@supports ') + rule.conditionText + '{' + inner + '}';
                    }
                }
            }
            return out;
        };
        var css = 'html{font-size:calc(100%*var(--okaccess-scale,1))}';
        each(d.styleSheets, function (sheet) {
            if (sheet.ownerNode && /^okaccess/.test(sheet.ownerNode.id)) {
                return;
            }
            try {
                css += walk(sheet.cssRules);
            } catch (e) {} // cross-origin stylesheet: not readable, left as it is
        });
        if (!style) {
            style = d.createElement('style');
            style.id = 'okaccess-scale';
        }
        if (style.textContent !== css) {
            style.textContent = css;
        }
        d.head.appendChild(style); // always last, after stylesheets added later
        inlineSizes(d);
    }

    function inlineSizes(scope) {
        each(scope.querySelectorAll('[style*="font-size"]'), function (element) {
            if (PX.test(element.style.fontSize)) {
                element.style.fontSize = element.style.fontSize.replace(PX, 'calc($1px*var(--okaccess-scale,1))');
            }
        });
    }

    // Many sites build their buttons out of plain elements: the pointer cursor is the only thing that
    // says so. The topmost element showing it is marked, so highlight and large cursor reach it too.
    // Some components show the pointer only on hover (the days of a date picker): at rest nothing says
    // they are clickable. Those rules are read from the stylesheets: their selector without ":hover" is
    // what to mark, minus what another hover rule turns back to a plain cursor (disabled days).
    function hoverRules() {
        var on = [], off = [];
        var walk = function (rules) {
            each(rules, function (rule) {
                if (rule.styleSheet) {
                    try {
                        walk(rule.styleSheet.cssRules);
                    } catch (e) {}
                } else if (rule.selectorText && rule.style) {
                    var cursor = rule.style.cursor;
                    if (cursor && rule.selectorText.indexOf(':hover') > -1) {
                        rule.selectorText.split(',').forEach(function (selector) {
                            if (selector.indexOf(':hover') < 0) {
                                return;
                            }
                            selector = selector.replace(/:hover/g, '').trim();
                            try {
                                d.querySelector(selector); // throws on what is left of a broken split
                                (cursor === 'pointer' ? on : off).push(selector);
                            } catch (e) {}
                        });
                    }
                } else if (rule.cssRules) {
                    walk(rule.cssRules);
                }
            });
        };
        each(d.styleSheets, function (sheet) {
            try {
                walk(sheet.cssRules);
            } catch (e) {}
        });
        hoverOn = on.join(',');
        hoverOff = off.join(',');
    }

    function markClickable(from) {
        var attribute = root.getAttribute(ATTR);
        var ownCursor = isOn('cursor') && attribute !== null;
        if (ownCursor) {
            root.removeAttribute(ATTR); // our large cursor would hide the page's own pointer
        }
        var walk = function (element, inherited) {
            if (element === host) {
                return;
            }
            var style = w.getComputedStyle(element);
            var pointer = style.cursor === 'pointer' || (!!hoverOn && element.matches(hoverOn) && !(hoverOff && element.matches(hoverOff)));
            // Only a link that is plain text in a sentence is underlined. Any other link (a box, a block,
            // an icon) is a button to the eye and gets the ring. A link that is just a picture (a logo, a
            // flag) is often a box of odd shape: there the ring goes on the picture itself.
            var link = element.closest('a');
            var drawn = parseFloat(style.borderTopWidth) > 0 || !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(style.backgroundColor);
            var boxed;
            if (element === link) {
                boxed = element.textContent.trim() ? style.display !== 'inline' || drawn : drawn || !element.querySelector(PICTURE);
            } else {
                boxed = !!link && element.matches(PICTURE) && !link.textContent.trim();
            }
            if (boxed || (pointer && !inherited && !element.matches(NATIVE))) {
                element.setAttribute(CLICK, '');
            } else if (element.hasAttribute(CLICK)) {
                element.removeAttribute(CLICK);
            }
            for (var child = element.firstElementChild; child; child = child.nextElementSibling) {
                walk(child, pointer);
            }
        };
        var parent = from.parentElement;
        walk(from, !!parent && w.getComputedStyle(parent).cursor === 'pointer');
        if (ownCursor) {
            root.setAttribute(ATTR, attribute);
        }
    }

    // Content added later (a calendar, a list loaded on demand). Runs only while an option needs it.
    function watch(active) {
        if (!active) {
            if (observer) {
                observer.disconnect();
                observer = null;
            }
            return;
        }
        if (observer || !d.body || !w.MutationObserver) {
            return;
        }
        // Changes are collected and handled together shortly after: pages often add markup first and
        // set its classes (a disabled day, a sold-out slot) a moment later.
        var queue = [], timer;
        var flush = function () {
            timer = 0;
            var marking = isOn('links') || isOn('cursor');
            var scaling = (SCALES[state.text | 0] || 1) > 1;
            queue.splice(0).forEach(function (element) {
                if (!element.isConnected) {
                    return;
                }
                if (marking) {
                    markClickable(element);
                }
                if (scaling) {
                    inlineSizes(element.parentNode || element);
                }
            });
        };
        var enqueue = function (element) {
            if (element.nodeType === 1 && element !== host && queue.indexOf(element) < 0) {
                queue.push(element);
                timer = timer || setTimeout(flush, 120);
            }
        };
        observer = new MutationObserver(function (records) {
            records.forEach(function (record) {
                if (record.type === 'attributes') {
                    enqueue(record.target);
                } else {
                    each(record.addedNodes, enqueue);
                }
            });
        });
        observer.observe(d.body, {childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'disabled', 'aria-disabled']});
    }

    function guide(active) {
        if (!active) {
            if (guideBar) {
                guideBar.hidden = true;
            }
            return;
        }
        if (!guideBar) {
            if (!shadow) {
                return;
            }
            guideBar = node('div', {'class': 'gd'});
            shadow.firstChild.appendChild(guideBar);
            d.addEventListener('mousemove', function (event) {
                if (!guideBar.hidden) {
                    guideBar.style.top = event.clientY + 'px';
                }
            }, {passive: true});
        }
        guideBar.hidden = false;
    }

    // ---------------------------------------------------------------- UI (Shadow DOM: host CSS stays out)

    var TEXTS = {
        it: ['Accessibilità', 'Apri le opzioni di accessibilità', 'Chiudi', 'Dimensione del testo', 'Riduci il testo', 'Ingrandisci il testo',
            'Spaziatura del testo', 'Carattere più leggibile', 'Alto contrasto', 'Tema scuro', 'Scala di grigi',
            'Evidenzia link e pulsanti', 'Ferma le animazioni', 'Cursore grande', 'Guida di lettura', 'Ripristina', 'componente gratuito'],
        en: ['Accessibility', 'Open accessibility options', 'Close', 'Text size', 'Smaller text', 'Larger text',
            'Text spacing', 'More readable font', 'High contrast', 'Dark theme', 'Greyscale',
            'Highlight links and buttons', 'Stop animations', 'Large cursor', 'Reading guide', 'Reset', 'free component'],
        fr: ['Accessibilité', 'Ouvrir les options d’accessibilité', 'Fermer', 'Taille du texte', 'Réduire le texte', 'Agrandir le texte',
            'Espacement du texte', 'Police plus lisible', 'Contraste élevé', 'Thème sombre', 'Niveaux de gris',
            'Surligner liens et boutons', 'Arrêter les animations', 'Grand curseur', 'Guide de lecture', 'Réinitialiser', 'composant gratuit'],
        de: ['Barrierefreiheit', 'Optionen für Barrierefreiheit öffnen', 'Schließen', 'Textgröße', 'Text verkleinern', 'Text vergrößern',
            'Textabstand', 'Besser lesbare Schrift', 'Hoher Kontrast', 'Dunkles Design', 'Graustufen',
            'Links und Schaltflächen hervorheben', 'Animationen stoppen', 'Großer Mauszeiger', 'Lesehilfe', 'Zurücksetzen', 'kostenlose Komponente'],
        es: ['Accesibilidad', 'Abrir las opciones de accesibilidad', 'Cerrar', 'Tamaño del texto', 'Reducir el texto', 'Ampliar el texto',
            'Espaciado del texto', 'Fuente más legible', 'Alto contraste', 'Tema oscuro', 'Escala de grises',
            'Resaltar enlaces y botones', 'Detener las animaciones', 'Cursor grande', 'Guía de lectura', 'Restablecer', 'componente gratuito']
    };
    var T = TEXTS[(cfg.lang || root.lang || 'en').slice(0, 2).toLowerCase()] || TEXTS.en;

    // key, label index, icon path (24x24, stroked)
    var TILES = [
        ['spacing', 6, 'M9 6h12M9 12h12M9 18h12M3 8l2-3 2 3M3 16l2 3 2-3M5 5v14'],
        ['font', 7, 'M3 19L9 5l6 14M5.5 14h7M20 19v-9M17 10h3'],
        ['contrast', 8, 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 3v18M12 7h7.5M12 12h9M12 17h7.5'],
        ['dark', 9, 'M20 14.5A8.5 8.5 0 019.5 4a7 7 0 1010.5 10.5z'],
        ['gray', 10, 'M12 3s6 6.5 6 11a6 6 0 01-12 0c0-4.5 6-11 6-11z'],
        ['links', 11, 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1'],
        ['motion', 12, 'M9 5v14M15 5v14'],
        ['cursor', 13, 'M5 3l14 9-6 1.5 3.5 6.5-2.5 1.5L10.5 15 6 19z'],
        ['guide', 14, 'M3 12h18M6 7h12M6 17h12']
    ];

    function each(list, fn) {
        Array.prototype.forEach.call(list, fn);
    }

    function node(tag, attributes, html) {
        var element = d.createElement(tag);
        for (var name in attributes) {
            element.setAttribute(name, attributes[name]);
        }
        if (html) {
            element.innerHTML = html;
        }
        return element;
    }

    function icon(path) {
        return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + path + '"/></svg>';
    }

    function mount() {
        if (host || !d.body) {
            return;
        }
        var position = (cfg.position || 'bottom-left').split('-');
        var corner = position[0] + ':calc(var(--okaccess-y,16px) + env(safe-area-inset-' + position[0] + ',0px));' +
                position[1] + ':var(--okaccess-x,16px);';
        host = node('okaccess-root');
        shadow = host.attachShadow({mode: 'open'});
        shadow.innerHTML = '<div class="w"><style>' +
                '.w{all:initial;font:400 clamp(15px,4.2vw,17px)/1.35 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#14161a;--a:' + (cfg.accent || '#1a4fd6').replace(/[^#\w(),.% -]/g, '') + ';--i:' + (cfg.accentText || '#fff').replace(/[^#\w(),.% -]/g, '') + '}' +
                '*{box-sizing:border-box}' +
                'button{font:inherit;color:inherit;cursor:pointer;border:0;background:none;margin:0;padding:0}' +
                ':focus-visible{outline:3px solid #000;outline-offset:2px;box-shadow:0 0 0 6px #ffd400}' +
                '[hidden]{display:none!important}' +
                '.l{position:fixed;z-index:2147483000;' + corner + 'width:3em;height:3em;min-width:44px;min-height:44px;border-radius:50%;background:var(--a);color:var(--i);display:grid;place-items:center;border:2px solid #fff;box-shadow:0 2px 10px rgba(0,0,0,.35)}' +
                '.l svg{width:1.9em;height:1.9em}' +
                // Tab: flush to the side edge, rounded on the inner side only.
                '.l.tab{' + position[1] + ':0;' + position[0] + ':calc(var(--okaccess-y,50px) + env(safe-area-inset-' + position[0] + ',0px));width:2.5em;height:2.75em;min-width:40px;' +
                'border-' + position[1] + ':0;border-radius:' + (position[1] === 'left' ? '0 .5em .5em 0' : '.5em 0 0 .5em') + '}' +
                '.l.tab svg{width:1.6em;height:1.6em}' +
                (position[1] === 'right' ? '.l.tab span{right:auto;left:-.15em}' : '') +
                '.l span{position:absolute;top:-.15em;right:-.15em;width:.9em;height:.9em;border-radius:50%;background:#ffd400;border:2px solid #000}' +
                // The panel follows the chosen text size (up to 130%); the launcher never changes size.
                '.p{font-size:calc(1em*min(var(--okaccess-scale,1),1.3));position:fixed;z-index:2147483001;' + position[0] + ':calc(16px + env(safe-area-inset-' + position[0] + ',0px));' + position[1] + ':16px;width:min(24em,calc(100vw - 32px));max-height:min(40em,calc(100vh - 32px));max-height:min(40em,calc(100dvh - 32px));overflow:hidden auto;overscroll-behavior:contain;background:#fff;border-radius:1em;padding:0 1em 1em;box-shadow:0 8px 40px rgba(0,0,0,.4);border:1px solid #c9ced6}' +
                '@media (max-width:560px){.p{left:0;right:0;bottom:0;top:auto;width:auto;max-height:88dvh;border-radius:1em 1em 0 0;padding-bottom:calc(1em + env(safe-area-inset-bottom,0px))}}' +
                // The way out stays in sight while the options scroll.
                '.h{display:flex;align-items:center;justify-content:space-between;position:sticky;top:0;z-index:1;margin:0 -1em .6em;padding:.8em 1em .6em;background:#fff;border-bottom:1px solid #c9ced6}' +
                'h2{margin:0;font-size:1.2em;font-weight:700}' +
                '.x,.s button{width:2.75em;height:2.75em;border-radius:50%;background:#eef1f5;display:grid;place-items:center;font-size:1em;font-weight:700}' +
                '.x svg{width:1.2em;height:1.2em}' +
                '.s{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.5em;padding:.6em .75em;border:2px solid #c9ced6;border-radius:.75em;margin-bottom:.6em}' +
                '.s div{display:flex;align-items:center;gap:.5em}' +
                '.s output{min-width:3.2em;text-align:center;font-weight:700}' +
                '.s button:disabled{opacity:.35;cursor:default}' +
                '.g{display:grid;grid-template-columns:1fr 1fr;gap:.6em}' +
                '.t{display:flex;flex-direction:column;align-items:flex-start;gap:.4em;min-height:4.8em;padding:.7em 2em .7em .7em;border:2px solid #c9ced6;border-radius:.75em;text-align:left;position:relative;line-height:1.25}' +
                '.t svg{width:1.5em;height:1.5em;flex:none}' +
                '.t[aria-pressed=true]{background:var(--a);border-color:var(--a);color:var(--i)}' +
                '.t[aria-pressed=true]::after{content:"\\2713";position:absolute;top:.55em;right:.7em;font-weight:700}' +
                '.r{margin-top:.6em;width:100%;min-height:2.75em;padding:.6em;border-radius:.75em;background:#eef1f5;font-weight:600}' +
                // The credit sits on the white panel, so it never depends on the accent colour.
                '.c{display:flex;align-items:center;justify-content:center;gap:.5em;margin:.4em 0 -.5em;min-height:2.75em;font-size:.8em;color:#4a5160;text-decoration:none;border-radius:.75em}' +
                '.c svg{width:1.95em;height:1.2em;flex:none}' +
                '.c b{color:#14161a}' +
                '.c:hover span{text-decoration:underline}' +
                '.gd{position:fixed;left:0;right:0;top:-9em;height:.7em;margin-top:.9em;background:rgba(255,212,0,.6);border-top:2px solid #000;border-bottom:2px solid #000;pointer-events:none;z-index:2147483002}' +
                '</style></div>';
        var wrap = shadow.firstChild;

        launcher = node('button', {'class': 'l', type: 'button', 'aria-label': T[1], 'aria-haspopup': 'dialog', 'aria-expanded': 'false'},
                '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="4.5" r="2.2" fill="currentColor"/>' +
                '<path d="M4 9h16M12 9v6l-3.5 6M12 15l3.5 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
                '<span hidden></span>');
        launcher.hidden = cfg.launcher === 'none';
        if (cfg.launcher === 'tab') {
            launcher.classList.add('tab');
        }
        launcher.addEventListener('click', toggle);
        wrap.appendChild(launcher);

        // Bootstrap-like modals pull focus back when it lands outside them: keep ours.
        host.addEventListener('focusin', function (event) {
            event.stopPropagation();
        });
        d.body.appendChild(host);

        d.addEventListener('click', function (event) {
            var opener = event.target.closest && event.target.closest('[data-okaccess-open]');
            if (opener) {
                event.preventDefault();
                open(opener);
            } else if (panel && !panel.hidden && event.target !== host) {
                close();
            }
        });
        d.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && panel && !panel.hidden) {
                close();
            }
        });
    }

    function buildPanel() {
        panel = node('div', {'class': 'p', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'okaccess-t'},
                '<div class="h"><h2 id="okaccess-t">' + T[0] + '</h2><button type="button" class="x" aria-label="' + T[2] + '">' + icon('M6 6l12 12M18 6L6 18') + '</button></div>' +
                '<div class="s"><span id="okaccess-s">' + T[3] + '</span><div role="group" aria-labelledby="okaccess-s">' +
                '<button type="button" data-step="-1" aria-label="' + T[4] + '">A−</button><output aria-live="polite"></output>' +
                '<button type="button" data-step="1" aria-label="' + T[5] + '">A+</button></div></div>' +
                '<div class="g">' + TILES.map(function (tile) {
                    var pointerOnly = (tile[0] === 'cursor' || tile[0] === 'guide') && !finePointer;
                    return pointerOnly ? '' : '<button type="button" class="t" data-key="' + tile[0] + '">' + icon(tile[2]) + '<span>' + T[tile[1]] + '</span></button>';
                }).join('') + '</div>' +
                '<button type="button" class="r">' + T[15] + '</button>' +
                '<a class="c" href="https://github.com/overallmedia/okAccess" target="_blank" rel="noopener">' +
                '<svg viewBox="0 0 176 108" aria-hidden="true"><path fill="#00c3b2" d="M115 24L134 1C135 0 135 0 136 0H173C174 0 175 1 176 2C176 3 176 4 175 4L135 54L175 104C176 105 176 106 176 107C175 108 174 108 173 108H135L108 75V108H86C87 107 88 106 89 105C106 88 108 56 108 33L115 24Z"/>' +
                '<path fill="#ee4564" d="M108 9C108 6 108 5 108 3C108 2 107 0 105 0C104 0 102 0 100 0C95 0 91 0 85 0C71 0 58 1 48 3C34 6 23 12 15 19C-5 39-5 72 15 93C25 103 38 108 52 108C66 108 79 103 89 93C110 73 109 31 108 9ZM65 69C62 72 57 74 52 74C47 74 43 72 40 69C32 62 32 50 40 43C43 40 47 38 52 38C57 38 62 40 65 43C69 47 70 51 70 56C70 61 69 65 65 69Z"/></svg>' +
                '<span><b>okAccess</b> · ' + T[16] + '</span></a>');
        panel.addEventListener('click', function (event) {
            var button = event.target.closest('button');
            if (!button) {
                return;
            }
            if (button.dataset.key) {
                set(button.dataset.key, !isOn(button.dataset.key));
            } else if (button.dataset.step) {
                set('text', (state.text | 0) + (+button.dataset.step));
            } else if (button.className === 'r') {
                reset();
            } else {
                close();
            }
        });
        panel.addEventListener('keydown', function (event) {
            if (event.key !== 'Tab') {
                return;
            }
            var buttons = panel.querySelectorAll('button:not(:disabled),a');
            var first = buttons[0], last = buttons[buttons.length - 1];
            if (event.shiftKey && shadow.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && shadow.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        });
        shadow.firstChild.appendChild(panel);
        syncPanel();
    }

    function syncPanel() {
        var level = state.text | 0;
        panel.querySelector('output').textContent = Math.round(SCALES[level] * 100) + '%';
        var steps = panel.querySelectorAll('[data-step]');
        // A disabled button drops the focus: hand it to its twin.
        if (shadow.activeElement === steps[0] && level === 0) {
            steps[1].focus();
        } else if (shadow.activeElement === steps[1] && level === SCALES.length - 1) {
            steps[0].focus();
        }
        steps[0].disabled = level === 0;
        steps[1].disabled = level === SCALES.length - 1;
        each(panel.querySelectorAll('[data-key]'), function (button) {
            button.setAttribute('aria-pressed', isOn(button.dataset.key) ? 'true' : 'false');
        });
    }

    var returnFocus;

    function open(opener) {
        mount();
        if (!host) {
            return;
        }
        var wasOpen = panel && !panel.hidden;
        if (!panel) {
            buildPanel();
        }
        returnFocus = opener && opener.focus ? opener : launcher;
        panel.hidden = false;
        if (!wasOpen) {
            emit('open');
        }
        launcher.setAttribute('aria-expanded', 'true');
        panel.querySelector('.x').focus();
    }

    function close() {
        if (!panel || panel.hidden) {
            return;
        }
        panel.hidden = true;
        launcher.setAttribute('aria-expanded', 'false');
        if (returnFocus && returnFocus.focus) {
            returnFocus.focus();
        }
    }

    function toggle() {
        if (panel && !panel.hidden) {
            close();
        } else {
            open();
        }
    }

    // ---------------------------------------------------------------- boot

    w.okAccess = {
        open: open,
        close: close,
        toggle: toggle,
        set: set,
        reset: reset,
        get state() {
            return JSON.parse(JSON.stringify(state));
        }
    };

    apply(); // as early as possible: attributes on <html> before the first paint when the file is cached
    function ready() {
        mount();
        apply();
    }
    if (d.readyState === 'loading') {
        d.addEventListener('DOMContentLoaded', ready);
    } else {
        ready();
    }
    // Stylesheets and jQuery that arrive late.
    w.addEventListener('load', apply);
})(window, document);
