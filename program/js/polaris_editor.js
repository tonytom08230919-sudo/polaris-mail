// SPDX-License-Identifier: GPL-3.0-or-later
// Apply to both editor.js and the prebuilt editor.min.js in Roundcube Complete.
// TinyMCE 5 lacks the iframe and embed safeguards introduced in later versions.
rcmail.addEventListener('editor-init', function (event) {
    'use strict';
    var config = event.config;
    var setup = config.setup;
    var blocked = 'iframe,object,embed';

    config.plugins = config.plugins.replace(/\bmedia\b/g, '');
    config.toolbar = config.toolbar.replace(/\bmedia\b/g, '');
    config.file_picker_types = 'image';
    config.invalid_elements = [config.invalid_elements, blocked].filter(Boolean).join(',');
    // This policy belongs to the editable document only, never the enclosing mail UI.
    config.content_security_policy = "object-src 'none'; frame-src 'none'; " + (config.content_security_policy || '');
    config.setup = function (editor) {
        setup.call(this, editor);
        editor.on('PreInit', function () {
            function discard(nodes) {
                nodes.forEach(function (node) { node.remove(); });
            }
            editor.parser.addNodeFilter(blocked, discard);
            editor.serializer.addNodeFilter(blocked, discard);
        });
    };
});
