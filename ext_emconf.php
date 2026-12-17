<?php

$EM_CONF[$_EXTKEY] = [
    'title' => 'Redaktionshelfer',
    'description' => 'Writes texts and pictures from a prompt or an e-mail, as a button in the rich text editor. The AI model (Gemma 4) runs in the browser of the editor: no cloud service, no API costs. Hergestellt im Sauerland – EMBERGSOFT',
    'category' => 'be',
    'author' => 'EMBERGSOFT',
    'author_company' => 'EMBERGSOFT',
    'state' => 'beta',
    'version' => '0.1.1',
    'constraints' => [
        'depends' => ['php' => '8.2.0-8.5.99', 'typo3' => '14.3.0-14.99.99', 'rte_ckeditor' => '14.3.0-14.99.99'],
        'conflicts' => [],
        'suggests' => [],
    ],
];
