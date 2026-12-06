/*! okAccess 1.3.2 - self-hosted accessibility preferences panel. No dependencies, one file, no network calls.
 * https://github.com/overallmedia/okAccess - MIT License
 *
 * Embed (anywhere, ideally in <head>):
 *   <script async src="/okaccess/okaccess.js"></script>
 *
 * Optional data-* attributes on the script tag:
 *   data-lang       it | en | fr | de | es            (default: <html lang>)
 *   data-position   bottom-left | bottom-right | top-left | top-right   (default: bottom-left)
 *                   footer-left | footer-right = a tab flush to the bottom edge of the screen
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
    var TOGGLES = ['spacing', 'font', 'align', 'links', 'titles', 'motion', 'mute', 'cursor', 'guide', 'mask'];
    var PX = /^(-?[\d.]+)px$/;
    var CONTROLS = /(^|[^\w-])(input|select|textarea|button)(?![\w-])|form-control|(^|[^\w-])\.btn(?![\w-])/i;
    var finePointer = !!w.matchMedia && w.matchMedia('(hover:hover) and (pointer:fine)').matches;
    var state = load();
    var CLICK = 'data-okaccess-click';
    var NATIVE = 'a,button,input,select,textarea,label,summary,[role=button],[role=link]';
    var PICTURE = 'img,svg,picture';
    var KEEP = 'data-okaccess-keep';
    var TIGHT = 'data-okaccess-tight';
    var PLATE = 'data-okaccess-plate';
    var MUTED = 'data-okaccess-muted';
    var VEIL = 'data-okaccess-veil';
    var host, shadow, launcher, panel, followers = {}, observer, hoverOn, hoverOff, fxOff = false, lottieTries = 0;
    var bars = [], barsPadding = null, barsScrolled = false, barsTimer = 0;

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
        markDark(d.body);
        markVeils(d.body);
        fitBars();
        watch(marking || scale > 1 || isOn('dark') || isOn('contrast'));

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
        smil();

        each(d.querySelectorAll('audio,video'), mute);
        follow('gd', isOn('guide') && finePointer);
        follow('mk', isOn('mask') && finePointer);
        if (launcher) {
            shadow.firstChild.classList.toggle('dk', isOn('dark'));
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

    // SMIL animations run on the clock of their own <svg>: no CSS rule reaches them.
    function smil() {
        each(d.querySelectorAll('svg'), function (svg) {
            try {
                if (state.motion) {
                    if (!svg.animationsPaused() && svg.querySelector('animate,animateTransform,animateMotion,set')) {
                        svg.pauseAnimations();
                        svg.okaccess = 1;
                    }
                } else if (svg.okaccess) {
                    svg.okaccess = 0;
                    svg.unpauseAnimations();
                }
            } catch (e) {}
        });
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
        var selected = '.active,.selected,[aria-selected=true],[aria-pressed=true],[aria-checked=true]';
        var invert = 'filter:invert(1) hue-rotate(180deg)!important';
        var chosen = on('contrast') + ':not(#_)';
        var arrow = function (fill) {
            return 'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'48\' height=\'48\' viewBox=\'0 0 24 24\'%3E' +
                    '%3Cpath d=\'M4 2l15 11h-7.5l4 8-3 1.5-4-8L4 19z\' fill=\'%23' + fill + '\' stroke=\'%23' +
                    (fill === '000' ? 'fff' : '000') + '\' stroke-width=\'1.5\'/%3E%3C/svg%3E") 8 4';
        };
        var css =
                // WCAG 1.4.12 values
                on('spacing') + ' body *' + icons + '{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}' +
                on('font') + ' body *' + icons + '{font-family:Verdana,Tahoma,"DejaVu Sans",Arial,sans-serif!important}' +
                // A header bar that would wrap keeps its own spacing and gets a narrower readable font.
                on('spacing') + ':not(#_) [' + TIGHT + '] *{letter-spacing:normal!important;word-spacing:normal!important}' +
                on('font') + ':not(#_) [' + TIGHT + '] *' + icons + '{font-family:Arial,Helvetica,sans-serif!important}' +
                on('align') + ' body *' + icons + '{text-align:left!important}' +
                // Yellow halo inside a black ring: unlike the ring of a button, and it shows on any background.
                on('titles') + ' :is(h1,h2,h3,h4,h5,h6,[role=heading]){outline:2px solid #000!important;outline-offset:3px!important;box-shadow:0 0 0 3px #ffd400!important}' +
                // "a *" too: an underline does not reach table-cell or inline-block children by itself.
                on('links') + ' :is(a:not([' + CLICK + ']),a:not([' + CLICK + ']) *:not(i)){text-decoration:underline!important;text-decoration-thickness:.12em!important}' +
                // Links are often whole cards or logos: underline them, outline only real buttons.
                // Black ring with a white halo: it shows on any background, whatever the element's own colour.
                on('links') + ' :is(button,[role=button],input[type=submit],input[type=button],[' + CLICK + ']){outline:2px solid #000!important;outline-offset:2px!important;box-shadow:0 0 0 2px #fff!important}' +
                on('links') + ' :focus-visible{outline:3px solid #000!important;outline-offset:2px!important;box-shadow:0 0 0 6px #ffd400!important}' +
                // A tiny duration instead of "none": transitionend / animationend listeners still fire.
                // The root too: its scroll-behavior is the one that drives the page's own scrolling.
                on('motion') + ',' + on('motion') + ' *,' + on('motion') + ' *::before,' + on('motion') + ' *::after{animation-duration:.001ms!important;' +
                'animation-iteration-count:1!important;transition-duration:.001ms!important;scroll-behavior:auto!important}' +
                on('cursor') + ' *{cursor:' + arrow('000') + ',auto!important}' +
                on('cursor') + ' :is(' + clickable + ',label,select,[onclick],[' + CLICK + ']),' + on('cursor') + ' :is(a,button,[' + CLICK + ']) *{cursor:' + arrow('ffd400') + ',pointer!important}' +
                // A filter on the root element keeps position:fixed descendants anchored to the viewport.
                on('gray') + '{filter:grayscale(1)!important}' +
                on('dark') + '{' + invert + ';background-color:#fff}' +
                on('dark') + ' :is(' + media + ',[' + KEEP + ']){' + invert + '}' +
                on('dark') + ' [' + KEEP + '] :is(' + media + '){filter:none!important}' +
                // <picture> is turned back as a whole: turning its <img> back too would show a negative.
                on('dark') + ' picture img:not(#_){filter:none!important}' +
                on('dark') + ' img[' + PLATE + ']{background-color:#fff!important;box-shadow:0 0 0 .35em #fff!important;border-radius:.2em}' +
                // Forced colours. Empty elements keep their paint (bars, dots, overlays, swatches).
                on('contrast') + ' body *:not(img):not(svg):not(svg *):not(video){color:#000!important;text-shadow:none!important}' +
                on('contrast') + ' body *:not(img):not(svg):not(svg *):not(video):not(:empty):not([' + VEIL + ']),' + on('contrast') + ' body :is(input,select,textarea){' +
                'background-color:#fff!important;border-color:#000!important}' +
                on('contrast') + ' body :is(a,a *){color:#0000c8!important;text-decoration:underline!important}' +
                on('contrast') + ' body :is(button,[role=button],input,select,textarea){border:2px solid #000!important}' +
                // What is chosen must stay evident once colours are flattened.
                // Where you are in a menu: marked, not filled (themes flag every link to the same page).
                on('contrast') + ' body [aria-current]:not([aria-current=false]){font-weight:700!important;text-decoration-thickness:.2em!important}' +
                // One more :not(#_): these must win over the forced colours above, whose selectors weigh more.
                chosen + ' body :is(' + selected + '),' + chosen + ' body :is(' + selected + ') *{color:#fff!important}' +
                chosen + ' body :is(' + selected + '),' + chosen + ' body :is(' + selected + ') *:not(:empty){background-color:#000!important}' +
                chosen + ' body :is(' + selected + ') :is(input,select,textarea){color:#000!important;background-color:#fff!important}';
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

    // Dark theme turns the page over: what is already dark (a coloured band, a footer, a filled button)
    // would come out pale, and a photo set from a stylesheet would come out negative. Those blocks are
    // marked and turned back, so they keep their own look. A marked block is not walked further.
    // A picture drawn in dark ink on a transparent ground (a logo) would vanish on the darkened page:
    // it gets a white plate.
    function luma(r, g, b) {
        return .2126 * r + .7152 * g + .0722 * b;
    }

    function darkInk(image) {
        if (!image.complete) {
            image.addEventListener('load', function () {
                markDark(image);
            }, {once: true});
            return false;
        }
        try {
            var canvas = d.createElement('canvas'), side = canvas.width = canvas.height = 32;
            var context = canvas.getContext('2d');
            context.drawImage(image, 0, 0, side, side);
            var data = context.getImageData(0, 0, side, side).data, clear = 0, ink = 0, sum = 0;
            for (var i = 0; i < data.length; i += 4) {
                if (data[i + 3] < 40) {
                    clear++;
                } else {
                    ink += data[i + 3];
                    sum += data[i + 3] * luma(data[i], data[i + 1], data[i + 2]);
                }
            }
            return clear > side * side * .15 && ink > 0 && sum / ink < 90;
        } catch (e) {
            return false; // an image from another origin cannot be read
        }
    }

    function markDark(from) {
        if (!from) {
            return;
        }
        if (!isOn('dark')) {
            each(d.querySelectorAll('[' + KEEP + '],[' + PLATE + ']'), function (element) {
                element.removeAttribute(KEEP);
                element.removeAttribute(PLATE);
            });
            return;
        }
        var outer = from.parentElement && from.parentElement.closest('[' + KEEP + ']');
        if (outer) {
            return;
        }
        var keep = function (element) {
            element.setAttribute(KEEP, '');
            each(element.querySelectorAll('[' + KEEP + ']'), function (inner) {
                inner.removeAttribute(KEEP);
            });
        };
        var walk = function (element) {
            if (element === host) {
                return;
            }
            if (element.parentElement.closest('[' + KEEP + ']')) {
                return true; // a block marked from one of its layers: nothing more to look at in it
            }
            var style = w.getComputedStyle(element);
            // A veil (an empty layer, dark and see-through, laid over a photo or behind a dialog) counts as dark.
            var bare = !element.firstElementChild && !element.textContent.trim();
            var colour = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(style.backgroundColor);
            var dark = !!colour && (colour[4] === undefined || +colour[4] > (bare ? .1 : .5)) && luma(colour[1], colour[2], colour[3]) < 128;
            if (!dark && style.backgroundImage.indexOf('gradient(') > -1 && style.backgroundImage.indexOf('url(') < 0) {
                // A gradient is dark when its stops are dark on average and all opaque (some of them, for a veil).
                var stops = style.backgroundImage.match(/rgba?\([^)]+\)/g) || [], total = 0, solid = 0;
                stops.forEach(function (stop) {
                    var parts = stop.match(/[\d.]+/g);
                    total += luma(parts[0], parts[1], parts[2]);
                    solid += parts[3] === undefined || +parts[3] > (bare ? .1 : .5) ? 1 : 0;
                });
                dark = solid > 0 && (bare || solid === stops.length) && total / stops.length < 128;
            }
            var large = element.offsetWidth >= 200 && element.offsetHeight >= 120;
            var picture = /^(IMG|VIDEO)$/.test(element.tagName);
            var photo = large && (picture || (style.backgroundImage.indexOf('url(') > -1 && /cover|contain/.test(style.backgroundSize)));
            if (dark || photo) {
                // An empty layer laid behind the text (a parallax photo, the picture of a slide): the text
                // over it must stay as it was written, so what is kept is the block of the same size that
                // holds both.
                var kept = element, area = element.offsetWidth * element.offsetHeight * 1.5;
                var layer = photo && /absolute|fixed/.test(style.position);
                while (layer && !kept.textContent.trim() && kept.parentElement !== d.body &&
                        kept.parentElement.offsetWidth * kept.parentElement.offsetHeight <= area) {
                    kept = kept.parentElement;
                }
                layer = kept !== element;
                if (!picture || (layer && kept.textContent.trim())) {
                    keep(kept);
                    return layer;
                }
            }
            element.removeAttribute(KEEP);
            if (element.tagName === 'IMG') {
                element.toggleAttribute(PLATE, darkInk(element));
                return;
            }
            for (var child = element.firstElementChild; child; child = child.nextElementSibling) {
                if (walk(child)) {
                    break;
                }
            }
        };
        walk(from);
        // A see-through bar laid over a kept block (a menu over the opening photo) is written for that
        // block: it is kept too.
        each(from === d.body ? d.querySelectorAll('[' + KEEP + ']') : [], function (block) {
            var box = block.getBoundingClientRect();
            if (box.width < 200 || box.height < 120 || box.bottom < 20 || box.top > w.innerHeight - 20) {
                return;
            }
            [.1, .5, .9].forEach(function (x) {
                var stack = d.elementsFromPoint(box.left + box.width * x, Math.max(box.top, 0) + 20);
                for (var i = 0; i < stack.length; i++) {
                    var over = stack[i];
                    if (over === block || block.contains(over) || over.closest('[' + KEEP + ']')) {
                        return;
                    }
                    if (over === host || over.contains(block)) {
                        continue;
                    }
                    // Kept on the positioned element itself: a filter on a plain wrapper would trap a
                    // pinned bar inside it, under the rest of the page.
                    for (var clear = true, bar = null; over && !over.contains(block); over = over.parentElement) {
                        var look = w.getComputedStyle(over), alpha = /, ([\d.]+)\)$/.exec(look.backgroundColor);
                        clear = clear && look.backgroundImage === 'none' && !!alpha && +alpha[1] < .5;
                        bar = look.position === 'static' ? bar : over;
                    }
                    if (clear && bar) {
                        keep(bar);
                    }
                    return;
                }
            });
        });
    }

    // High contrast paints every box white: a see-through layer over the whole window (the veil behind
    // a consent banner or a dialog) would hide the page, so it keeps its own background.
    function markVeils(from) {
        if (!from) {
            return;
        }
        if (!isOn('contrast')) {
            each(d.querySelectorAll('[' + VEIL + ']'), function (element) {
                element.removeAttribute(VEIL);
            });
            return;
        }
        var layers = [];
        each([from].concat([].slice.call(from.querySelectorAll('*'))), function (element) {
            if (element === host || w.getComputedStyle(element).position !== 'fixed') {
                return;
            }
            var box = element.getBoundingClientRect();
            if (box.width >= w.innerWidth * .9 && box.height >= w.innerHeight * .9) {
                layers.push(element);
            }
        });
        if (!layers.length) {
            return;
        }
        // Their own background is read with our rules switched off, transitions too.
        var still = d.createElement('style');
        still.textContent = '*{transition:none!important}';
        d.head.appendChild(still);
        var attribute = root.getAttribute(ATTR);
        root.removeAttribute(ATTR);
        layers.forEach(function (element) {
            var alpha = /, ([\d.]+)\)$/.exec(w.getComputedStyle(element).backgroundColor);
            element.toggleAttribute(VEIL, !!alpha && +alpha[1] < 1);
        });
        root.setAttribute(ATTR, attribute);
        still.remove();
    }

    // Themes pin their header to the top with offsets written for its usual height (the bar below it,
    // the page padding). Larger or wider text makes the header taller: the bars then cover each other
    // and the top of the page. So: a bar whose menu would wrap onto more rows gets a smaller text step,
    // the bars are stacked again, and the page is pushed down by what they have grown.
    function fixedBars() {
        var out = [], width = root.clientWidth, height = w.innerHeight;
        each(d.body.querySelectorAll('*'), function (element) {
            var style = w.getComputedStyle(element);
            // A page header in the normal flow grows by itself, but its menu can still wrap out of it.
            var flow = style.position !== 'fixed';
            if (element === host || (flow && !element.matches('header,[role=banner]')) || style.display === 'none' || style.visibility === 'hidden') {
                return;
            }
            var box = element.getBoundingClientRect(), top = box.top + (flow ? w.scrollY : 0);
            if (box.width >= width * .9 && box.height > 0 && box.height < height * .5 && top > -2 && top < height * .3) {
                out.push({element: element, flow: flow, top: box.top, height: box.height, rows: barRows(element), inlineZoom: element.style.zoom,
                    inlineTop: element.style.getPropertyValue('top'), inlineTopPriority: element.style.getPropertyPriority('top')});
            }
        });
        return out.sort(function (a, b) {
            return a.top - b.top;
        });
    }

    // On how many rows the links of a bar sit, plus one for each link that runs over a picture (the logo)
    // or off the right edge of the screen.
    function barRows(bar) {
        var centres = [], crossed = 0;
        var pictures = [].map.call(bar.querySelectorAll('img'), function (picture) {
            return [picture, picture.getBoundingClientRect()];
        });
        each(bar.querySelectorAll('a,button'), function (element) {
            var box = element.getBoundingClientRect();
            if (!box.width || !box.height || w.getComputedStyle(element).visibility === 'hidden') {
                return;
            }
            centres.push(box.top + box.height / 2);
            if (box.right > root.clientWidth + 2) {
                crossed++; // a menu that does not wrap runs off the screen instead
            }
            pictures.forEach(function (picture) {
                var other = picture[1];
                if (other.width && !element.contains(picture[0]) && box.left < other.right - 2 && box.right > other.left + 2 &&
                        box.top < other.bottom - 2 && box.bottom > other.top + 2) {
                    crossed++;
                }
            });
        });
        centres.sort(function (a, b) {
            return a - b;
        });
        return centres.reduce(function (rows, centre, i) {
            return rows + (i && centre - centres[i - 1] > 14 ? 1 : 0);
        }, (centres.length ? 1 : 0) + crossed);
    }

    function fitBars() {
        var scale = SCALES[state.text | 0] || 1;
        var active = !!d.body && (scale > 1 || isOn('spacing') || isOn('font'));
        if (!active && !bars.length && barsPadding === null) {
            return;
        }
        bars.forEach(function (bar) {
            bar.element.style.removeProperty('--okaccess-scale');
            bar.element.style.zoom = bar.inlineZoom;
            bar.element.removeAttribute(TIGHT);
            if (!bar.flow) {
                bar.element.style.setProperty('top', bar.inlineTop, bar.inlineTopPriority);
            }
        });
        bars = [];
        if (barsPadding !== null) {
            d.body.style.setProperty('padding-top', barsPadding[0], barsPadding[1]);
            barsPadding = null;
        }
        if (!active) {
            return;
        }
        // The usual geometry is measured with our adjustments switched off, transitions too.
        var still = d.createElement('style');
        still.textContent = '*{transition:none!important}';
        d.head.appendChild(still);
        var attribute = root.getAttribute(ATTR);
        root.removeAttribute(ATTR);
        root.style.setProperty('--okaccess-scale', 1);
        var usual = fixedBars();
        var padding = parseFloat(w.getComputedStyle(d.body).paddingTop) || 0;
        if (attribute !== null) {
            root.setAttribute(ATTR, attribute);
        }
        if (scale > 1) {
            root.style.setProperty('--okaccess-scale', scale);
        } else {
            root.style.removeProperty('--okaccess-scale');
        }
        var bottom = 0, usualBottom = 0;
        usual.forEach(function (bar) {
            var step = SCALES.indexOf(scale);
            while (step > 0 && barRows(bar.element) > bar.rows) {
                bar.element.style.setProperty('--okaccess-scale', SCALES[--step]);
            }
            // Sizes that hang from the root (rem) do not follow the bar's own step: the whole bar is
            // zoomed back to the largest step that fits.
            if (scale > 1 && barRows(bar.element) > bar.rows) {
                bar.element.style.removeProperty('--okaccess-scale');
                step = SCALES.indexOf(scale);
                while (step > 0 && barRows(bar.element) > bar.rows) {
                    bar.element.style.zoom = SCALES[--step] / scale;
                }
            }
            // Still wrapping at the usual size: wider spacing and the wider font are given up in this bar.
            if ((isOn('spacing') || isOn('font')) && barRows(bar.element) > bar.rows) {
                bar.element.setAttribute(TIGHT, '');
            }
            if (bar.flow) {
                return;
            }
            bar.grown = bar.element.getBoundingClientRect().height;
            var shift = 0;
            usual.forEach(function (above) {
                if (above !== bar && above.grown && above.top + above.height / 2 <= bar.top) {
                    shift += above.grown - above.height;
                }
            });
            if (shift > 0) {
                bar.element.style.setProperty('top', (bar.top + shift) + 'px', 'important');
            }
            usualBottom = Math.max(usualBottom, bar.top + bar.height);
            bottom = Math.max(bottom, bar.top + shift + bar.grown);
        });
        still.remove();
        bars = usual;
        if (bottom - usualBottom > 1) {
            barsPadding = [d.body.style.getPropertyValue('padding-top'), d.body.style.getPropertyPriority('padding-top')];
            d.body.style.setProperty('padding-top', (padding + bottom - usualBottom) + 'px', 'important');
        }
        // A header often shrinks once the page is scrolled: what was measured there is measured again at the top.
        barsScrolled = w.scrollY > 1;
    }

    function refitBars() {
        clearTimeout(barsTimer);
        barsTimer = setTimeout(fitBars, 150);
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
                markDark(element);
                markVeils(element);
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

    // A bar that follows the pointer: the reading guide (a line) and the reading mask (a window in a veil).
    function follow(name, active) {
        var bar = followers[name];
        if (!bar) {
            if (!active || !shadow) {
                return;
            }
            bar = followers[name] = node('div', {'class': name});
            shadow.firstChild.appendChild(bar);
            d.addEventListener('mousemove', function (event) {
                if (!bar.hidden) {
                    bar.style.top = event.clientY + 'px';
                }
            }, {passive: true});
        }
        bar.hidden = !active;
    }

    // Only what we silenced is given its sound back. Players inside a frame are out of reach.
    function mute(media) {
        if (isOn('mute')) {
            if (!media.muted) {
                media.muted = true;
                media.setAttribute(MUTED, '');
            }
        } else if (media.hasAttribute(MUTED)) {
            media.muted = false;
            media.removeAttribute(MUTED);
        }
    }

    // ---------------------------------------------------------------- UI (Shadow DOM: host CSS stays out)

    var TEXTS = {
        it: ['Accessibilità', 'Apri le opzioni di accessibilità', 'Chiudi', 'Dimensione del testo', 'Riduci il testo', 'Ingrandisci il testo',
            'Spaziatura del testo', 'Carattere più leggibile', 'Alto contrasto', 'Tema scuro', 'Scala di grigi',
            'Evidenzia link e pulsanti', 'Ferma le animazioni', 'Cursore grande', 'Guida di lettura', 'Ripristina', 'componente gratuito',
            'Allinea il testo a sinistra', 'Evidenzia i titoli', 'Disattiva i suoni', 'Maschera di lettura'],
        en: ['Accessibility', 'Open accessibility options', 'Close', 'Text size', 'Smaller text', 'Larger text',
            'Text spacing', 'More readable font', 'High contrast', 'Dark theme', 'Greyscale',
            'Highlight links and buttons', 'Stop animations', 'Large cursor', 'Reading guide', 'Reset', 'free component',
            'Align text left', 'Highlight headings', 'Mute sounds', 'Reading mask'],
        fr: ['Accessibilité', 'Ouvrir les options d’accessibilité', 'Fermer', 'Taille du texte', 'Réduire le texte', 'Agrandir le texte',
            'Espacement du texte', 'Police plus lisible', 'Contraste élevé', 'Thème sombre', 'Niveaux de gris',
            'Surligner liens et boutons', 'Arrêter les animations', 'Grand curseur', 'Guide de lecture', 'Réinitialiser', 'composant gratuit',
            'Aligner le texte à gauche', 'Surligner les titres', 'Couper les sons', 'Masque de lecture'],
        de: ['Barrierefreiheit', 'Optionen für Barrierefreiheit öffnen', 'Schließen', 'Textgröße', 'Text verkleinern', 'Text vergrößern',
            'Textabstand', 'Besser lesbare Schrift', 'Hoher Kontrast', 'Dunkles Design', 'Graustufen',
            'Links und Schaltflächen hervorheben', 'Animationen stoppen', 'Großer Mauszeiger', 'Lesehilfe', 'Zurücksetzen', 'kostenlose Komponente',
            'Text linksbündig', 'Überschriften hervorheben', 'Töne stummschalten', 'Lesemaske'],
        es: ['Accesibilidad', 'Abrir las opciones de accesibilidad', 'Cerrar', 'Tamaño del texto', 'Reducir el texto', 'Ampliar el texto',
            'Espaciado del texto', 'Fuente más legible', 'Alto contraste', 'Tema oscuro', 'Escala de grises',
            'Resaltar enlaces y botones', 'Detener las animaciones', 'Cursor grande', 'Guía de lectura', 'Restablecer', 'componente gratuito',
            'Alinear el texto a la izquierda', 'Resaltar los títulos', 'Silenciar los sonidos', 'Máscara de lectura']
    };
    var T = TEXTS[(cfg.lang || root.lang || 'en').slice(0, 2).toLowerCase()] || TEXTS.en;

    // key, label index, icon path (24x24, stroked)
    var TILES = [
        ['spacing', 6, 'M9 6h12M9 12h12M9 18h12M3 8l2-3 2 3M3 16l2 3 2-3M5 5v14'],
        ['font', 7, 'M3 19L9 5l6 14M5.5 14h7M20 19v-9M17 10h3'],
        ['align', 17, 'M4 6h16M4 10h10M4 14h16M4 18h10'],
        ['contrast', 8, 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 3v18M12 7h7.5M12 12h9M12 17h7.5'],
        ['dark', 9, 'M20 14.5A8.5 8.5 0 019.5 4a7 7 0 1010.5 10.5z'],
        ['gray', 10, 'M12 3s6 6.5 6 11a6 6 0 01-12 0c0-4.5 6-11 6-11z'],
        ['links', 11, 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1'],
        ['titles', 18, 'M6 5v14M18 5v14M6 12h12'],
        ['motion', 12, 'M9 5v14M15 5v14'],
        ['mute', 19, 'M4 9v6h4l5 4V5L8 9zM16 9l5 6M21 9l-5 6'],
        ['cursor', 13, 'M5 3l14 9-6 1.5 3.5 6.5-2.5 1.5L10.5 15 6 19z'],
        ['guide', 14, 'M3 12h18M6 7h12M6 17h12'],
        ['mask', 20, 'M3 5h18M3 19h18M6 10h12v4H6z']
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
        // footer-*: the panel opens in the bottom corner, the launcher is a tab on the bottom edge.
        var footer = position[0] === 'footer';
        if (footer) {
            position[0] = 'bottom';
        }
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
                // Dark theme turns the whole page over, this layer too: the launcher keeps its colour.
                '.dk .l{filter:invert(1) hue-rotate(180deg)}' +
                // Tab: flush to the side edge (or to the bottom edge with footer-*), rounded on the inner side only.
                (footer
                        ? '.l.tab{bottom:0;' + position[1] + ':var(--okaccess-x,50px);width:2.75em;height:calc(2.5em + env(safe-area-inset-bottom,0px));min-height:40px;' +
                        'padding-bottom:env(safe-area-inset-bottom,0px);border-bottom:0;border-radius:.5em .5em 0 0}'
                        : '.l.tab{' + position[1] + ':0;' + position[0] + ':calc(var(--okaccess-y,50px) + env(safe-area-inset-' + position[0] + ',0px));width:2.5em;height:2.75em;min-width:40px;' +
                        'border-' + position[1] + ':0;border-radius:' + (position[1] === 'left' ? '0 .5em .5em 0' : '.5em 0 0 .5em') + '}') +
                '.l.tab svg{width:1.6em;height:1.6em}' +
                (position[1] === 'right' && !footer ? '.l.tab span{right:auto;left:-.15em}' : '') +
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
                '.mk{position:fixed;left:0;right:0;top:50%;height:7em;margin-top:-3.5em;box-shadow:0 0 0 100vmax rgba(0,0,0,.6);pointer-events:none;z-index:2147483000}' +
                '.dk .mk{box-shadow:0 0 0 100vmax rgba(255,255,255,.6)}' +
                '</style></div>';
        var wrap = shadow.firstChild;

        launcher = node('button', {'class': 'l', type: 'button', 'aria-label': T[1], 'aria-haspopup': 'dialog', 'aria-expanded': 'false'},
                '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="4.5" r="2.2" fill="currentColor"/>' +
                '<path d="M4 9h16M12 9v6l-3.5 6M12 15l3.5 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
                '<span hidden></span>');
        launcher.hidden = cfg.launcher === 'none';
        if (cfg.launcher === 'tab' || footer) {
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
                    var pointerOnly = /cursor|guide|mask/.test(tile[0]) && !finePointer;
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

    // Players started later (a slide, a pop-up) are silenced as they start; "play" does not bubble.
    d.addEventListener('play', function (event) {
        mute(event.target);
    }, true);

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
    w.addEventListener('resize', refitBars);
    w.addEventListener('scroll', function () {
        if (barsScrolled && w.scrollY <= 1) {
            barsScrolled = false;
            refitBars();
        }
    }, {passive: true});
})(window, document);
