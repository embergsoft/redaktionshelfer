<?php

return [
    'dependencies' => ['backend', 'rte_ckeditor'],
    'tags' => ['backend.form'],
    'imports' => [
        '@embergsoft/redaktionshelfer/ckeditor-button.js' => 'EXT:redaktionshelfer/Resources/Public/JavaScript/ckeditor-button.js',
        '@embergsoft/redaktionshelfer/window.js' => 'EXT:redaktionshelfer/Resources/Public/JavaScript/window.js',
        '@embergsoft/redaktionshelfer/infographic.js' => 'EXT:redaktionshelfer/Resources/Public/JavaScript/infographic.js',
        '@embergsoft/redaktionshelfer/icons.js' => 'EXT:redaktionshelfer/Resources/Public/JavaScript/icons.js',
        '@embergsoft/redaktionshelfer/prompts.js' => 'EXT:redaktionshelfer/Resources/Public/JavaScript/prompts.js',
        '@embergsoft/redaktionshelfer/markdown.js' => 'EXT:redaktionshelfer/Resources/Public/JavaScript/markdown.js',
        '@embergsoft/redaktionshelfer/numbers.js' => 'EXT:redaktionshelfer/Resources/Public/JavaScript/numbers.js',
    ],
];
