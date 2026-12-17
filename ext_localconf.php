<?php

defined('TYPO3') or die();

// Permissions of backend user groups ("Custom module options"). Admins may do everything.
$GLOBALS['TYPO3_CONF_VARS']['BE']['customPermOptions']['redaktionshelfer'] = [
    'header' => 'LLL:EXT:redaktionshelfer/Resources/Private/Language/locallang.xlf:permission.header',
    'items' => [
        'use' => ['LLL:EXT:redaktionshelfer/Resources/Private/Language/locallang.xlf:permission.use', 'redaktionshelfer', 'LLL:EXT:redaktionshelfer/Resources/Private/Language/locallang.xlf:permission.use.description'],
        'mail' => ['LLL:EXT:redaktionshelfer/Resources/Private/Language/locallang.xlf:permission.mail', 'redaktionshelfer', 'LLL:EXT:redaktionshelfer/Resources/Private/Language/locallang.xlf:permission.mail.description'],
    ],
];

$GLOBALS['TYPO3_CONF_VARS']['SC_OPTIONS']['t3lib/class.t3lib_tcemain.php']['processDatamapClass']['redaktionshelfer']
    = \Embergsoft\Redaktionshelfer\Hook\CreatePictureElement::class;
