<?php
/**
 * Plugin Name: okAccess
 * Plugin URI: https://github.com/overallmedia/okAccess
 * Description: Accessibility preferences panel (text size, spacing, contrast, dark theme, motion…). One local file, no tracking, no external calls.
 * Version: 1.3.1
 * Requires at least: 5.8
 * Requires PHP: 7.4
 * Author: Overall
 * Author URI: https://www.overall.it
 * License: MIT
 * License URI: https://opensource.org/licenses/MIT
 *
 * Position and colour are chosen in Settings → okAccess. Other settings, all optional, in wp-config.php
 * or through the "okaccess_options" filter (a constant wins over the settings page):
 *   define('OKACCESS_LAUNCHER', 'tab');           // tab | round | none
 *   define('OKACCESS_POSITION', 'bottom-left');   // bottom-left | bottom-right | top-left | top-right | footer-left | footer-right
 *   define('OKACCESS_ACCENT', '#1a4fd6');
 *   define('OKACCESS_ACCENT_TEXT', '#fff');       // icons and text on the accent: a dark colour for a light accent
 *   define('OKACCESS_MEDIA', '.hero, .et_pb_section'); // elements showing photos as CSS backgrounds
 */

declare(strict_types=1);

if (!defined('ABSPATH')) {
    exit;
}

function okaccess_positions(): array
{
    return [
        'bottom-left' => 'Bottom left',
        'bottom-right' => 'Bottom right',
        'top-left' => 'Top left',
        'top-right' => 'Top right',
        'footer-left' => 'Footer left (tab on the bottom edge of the screen)',
        'footer-right' => 'Footer right (tab on the bottom edge of the screen)',
    ];
}

function okaccess_sanitize_position($value): string
{
    return is_string($value) && isset(okaccess_positions()[$value]) ? $value : 'bottom-left';
}

function okaccess_sanitize_accent($value): string
{
    return is_string($value) ? (string) sanitize_hex_color($value) : '';
}

function okaccess_accent(): string
{
    return defined('OKACCESS_ACCENT') ? (string) OKACCESS_ACCENT : okaccess_sanitize_accent(get_option('okaccess_accent'));
}

// Icons and text on the chosen colour: white, or a dark ink when white would read worse (a yellow, a light green).
function okaccess_accent_text(string $accent): string
{
    if (!preg_match('/^#([0-9a-f]{3}|[0-9a-f]{6})$/i', $accent)) {
        return '';
    }
    $hex = substr($accent, 1);
    if (strlen($hex) === 3) {
        $hex = $hex[0] . $hex[0] . $hex[1] . $hex[1] . $hex[2] . $hex[2];
    }
    $luminance = 0.0;
    foreach ([0.2126, 0.7152, 0.0722] as $index => $weight) {
        $channel = hexdec(substr($hex, $index * 2, 2)) / 255;
        $luminance += $weight * ($channel <= 0.04045 ? $channel / 12.92 : (($channel + 0.055) / 1.055) ** 2.4);
    }
    // Contrast with white is 1.05 / (L + 0.05), with the dark ink #14161a about (L + 0.05) / 0.058.
    return 1.05 / ($luminance + 0.05) >= ($luminance + 0.05) / 0.058 ? '' : '#14161a';
}

function okaccess_uninstall(): void
{
    delete_option('okaccess_position');
    delete_option('okaccess_accent');
}
register_uninstall_hook(__FILE__, 'okaccess_uninstall');

add_action('wp_head', static function (): void {
    $file = __DIR__ . '/okaccess.js';
    if (!is_readable($file)) {
        return;
    }
    $accent = okaccess_accent();
    $options = apply_filters('okaccess_options', [
        'lang' => substr((string) get_bloginfo('language'), 0, 2), // follows Polylang / WPML: it is the page language
        'launcher' => defined('OKACCESS_LAUNCHER') ? OKACCESS_LAUNCHER : 'tab',
        'position' => defined('OKACCESS_POSITION') ? OKACCESS_POSITION : okaccess_sanitize_position(get_option('okaccess_position')),
        'accent' => $accent,
        'accent-text' => defined('OKACCESS_ACCENT_TEXT') ? OKACCESS_ACCENT_TEXT : okaccess_accent_text($accent),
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

add_action('admin_init', static function (): void {
    register_setting('okaccess', 'okaccess_position', [
        'type' => 'string',
        'sanitize_callback' => 'okaccess_sanitize_position',
        'default' => 'bottom-left',
    ]);
    register_setting('okaccess', 'okaccess_accent', [
        'type' => 'string',
        'sanitize_callback' => 'okaccess_sanitize_accent',
        'default' => '',
    ]);
});

add_action('admin_enqueue_scripts', static function (string $hook): void {
    if ($hook !== 'settings_page_okaccess') {
        return;
    }
    wp_enqueue_style('wp-color-picker');
    wp_enqueue_script('wp-color-picker');
    wp_add_inline_script('wp-color-picker', 'jQuery(function ($) { $(".okaccess-colour").wpColorPicker(); });');
});

add_action('admin_menu', static function (): void {
    add_options_page('okAccess', 'okAccess', 'manage_options', 'okaccess', 'okaccess_settings_page');
});

add_filter('plugin_action_links_' . plugin_basename(__FILE__), static function (array $links): array {
    array_unshift($links, sprintf('<a href="%s">Settings</a>', esc_url(admin_url('options-general.php?page=okaccess'))));
    return $links;
});

function okaccess_settings_page(): void
{
    $locked = defined('OKACCESS_POSITION');
    $current = $locked ? (string) OKACCESS_POSITION : okaccess_sanitize_position(get_option('okaccess_position'));
    $accentLocked = defined('OKACCESS_ACCENT');
    ?>
    <div class="wrap">
        <h1>okAccess</h1>
        <p style="max-width: 46em;">
            An accessibility preferences panel for your visitors: text size, spacing and alignment, readable
            font, high contrast, dark theme, greyscale, highlighted links and headings, stopped animations,
            muted sounds, large cursor, reading guide and reading mask. It is one local file: no tracking, no
            external calls. It changes how the pages look and sound, and nothing else.
            <a href="https://github.com/overallmedia/okAccess" target="_blank" rel="noopener">Documentation and source code</a>
        </p>
        <form method="post" action="options.php">
            <?php settings_fields('okaccess'); ?>
            <table class="form-table" role="presentation">
                <tr>
                    <th scope="row"><label for="okaccess_position">Position</label></th>
                    <td>
                        <select name="okaccess_position" id="okaccess_position" <?php disabled($locked); ?>>
                            <?php foreach (okaccess_positions() as $value => $label) : ?>
                                <option value="<?php echo esc_attr($value); ?>" <?php selected($current, $value); ?>><?php echo esc_html($label); ?></option>
                            <?php endforeach; ?>
                        </select>
                        <p class="description">
                            <?php if ($locked) : ?>
                                Set by the <code>OKACCESS_POSITION</code> constant in <code>wp-config.php</code>: remove it to choose here.
                            <?php else : ?>
                                Where the button that opens the panel sits. If the site uses a page cache, clear it after saving.
                            <?php endif; ?>
                        </p>
                    </td>
                </tr>
                <tr>
                    <th scope="row"><label for="okaccess_accent">Colour</label></th>
                    <td>
                        <?php if ($accentLocked) : ?>
                            <code><?php echo esc_html(okaccess_accent()); ?></code>
                            <p class="description">
                                Set by the <code>OKACCESS_ACCENT</code> constant in <code>wp-config.php</code>: remove it to choose here.
                            </p>
                        <?php else : ?>
                            <input type="text" class="okaccess-colour" name="okaccess_accent" id="okaccess_accent"
                                   value="<?php echo esc_attr(okaccess_accent()); ?>" data-default-color="#1a4fd6">
                            <p class="description">
                                The colour of the button and of the panel. Choose one that stands out from the page;
                                icons and text on it turn dark by themselves when the colour is light.
                            </p>
                        <?php endif; ?>
                    </td>
                </tr>
            </table>
            <?php if (!$locked || !$accentLocked) {
                submit_button();
            } ?>
        </form>
    </div>
    <?php
}
