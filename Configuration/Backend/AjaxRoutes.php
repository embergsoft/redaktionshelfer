<?php

use Embergsoft\Redaktionshelfer\Controller\AjaxController;

return [
    'redaktionshelfer_mails' => ['path' => '/redaktionshelfer/mails', 'methods' => ['GET'], 'target' => AjaxController::class . '::mails'],
    'redaktionshelfer_mail' => ['path' => '/redaktionshelfer/mail', 'methods' => ['GET'], 'target' => AjaxController::class . '::mail'],
    'redaktionshelfer_photo' => ['path' => '/redaktionshelfer/photo', 'methods' => ['GET'], 'target' => AjaxController::class . '::photo'],
    'redaktionshelfer_model' => ['path' => '/redaktionshelfer/model', 'methods' => ['GET'], 'target' => AjaxController::class . '::model'],
    'redaktionshelfer_save' => ['path' => '/redaktionshelfer/save', 'methods' => ['POST'], 'target' => AjaxController::class . '::save'],
];
