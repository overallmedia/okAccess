<?php
/**
 * Plugin Name: okAccess
 * Plugin URI: https://github.com/overallmedia/okAccess
 * Description: Accessibility preferences panel (text size, spacing, contrast, dark theme, motion…). One local file, no tracking, no external calls.
 * Version: 1.2.0
 * Requires at least: 5.8
 * Requires PHP: 7.4
 * Author: Overall
 * Author URI: https://www.overall.it
 * License: MIT
 * License URI: https://opensource.org/licenses/MIT
 *
 * Settings, all optional, in wp-config.php or through the "okaccess_options" filter:
 *   define('OKACCESS_LAUNCHER', 'tab');           // tab | round | none
 *   define('OKACCESS_POSITION', 'bottom-left');   // bottom-left | bottom-right | top-left | top-right
 *   define('OKACCESS_ACCENT', '#1a4fd6');
 *   define('OKACCESS_ACCENT_TEXT', '#fff');       // icons and text on the accent: a dark colour for a light accent
 *   define('OKACCESS_MEDIA', '.hero, .et_pb_section'); // elements showing photos as CSS backgrounds
 */

declare(strict_types=1);

if (!defined('ABSPATH')) {
    exit;
}

add_action('wp_head', static function (): void {
    $file = __DIR__ . '/okaccess.js';
    if (!is_readable($file)) {
        return;
    }
    $options = apply_filters('okaccess_options', [
        'lang' => substr((string) get_bloginfo('language'), 0, 2), // follows Polylang / WPML: it is the page language
        'launcher' => defined('OKACCESS_LAUNCHER') ? OKACCESS_LAUNCHER : 'tab',
        'position' => defined('OKACCESS_POSITION') ? OKACCESS_POSITION : 'bottom-left',
        'accent' => defined('OKACCESS_ACCENT') ? OKACCESS_ACCENT : '',
        'accent-text' => defined('OKACCESS_ACCENT_TEXT') ? OKACCESS_ACCENT_TEXT : '',
        'media' => defined('OKACCESS_MEDIA') ? OKACCESS_MEDIA : '',
        'icons' => defined('OKACCESS_ICONS') ? OKACCESS_ICONS : '',
    ]);
    $attributes = '';
    foreach ($options as $name => $value) {
        if ($value !== '' && $value !== null && $value !== 'round') {
            $attributes .= sprintf(' data-%s="%s"', sanitize_key($name), esc_attr((string) $value));
        }
    }
    // data-cfasync / data-no-optimize: optimisation plugins must not defer or merge it (the tag carries the options).
    printf(
        '<script async data-cfasync="false" data-no-optimize="1" src="%s?v=%s"%s></script>' . "\n",
        esc_url(plugins_url('okaccess.js', __FILE__)),
        (string) filemtime($file),
        $attributes
    );
}, 1);
