<?php

declare(strict_types=1);

namespace Embergsoft\Redaktionshelfer\Command;

use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputArgument;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;
use Embergsoft\Redaktionshelfer\Service\ModelStorage;

#[AsCommand('redaktionshelfer:model:install', 'Downloads an AI model to this server and prepares it for the browser')]
final class ModelInstallCommand extends Command
{
    public function __construct(private readonly ModelStorage $models)
    {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this->addArgument('model', InputArgument::OPTIONAL, 'text (3.6 GB, needed) or picture (0.9 GB, AI pictures)', 'text')
            ->addOption('source', null, InputOption::VALUE_REQUIRED, 'Folder with the original files instead of a download', '');
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $model = (string)$input->getArgument('model');
        if (!isset(ModelStorage::MODELS[$model])) {
            $output->writeln('<error>Unknown model, possible: ' . implode(', ', array_keys(ModelStorage::MODELS)) . '</error>');
            return self::INVALID;
        }
        $output->writeln(ModelStorage::MODELS[$model]['title']);
        $this->models->install($model, (string)$input->getOption('source'), static fn(string $line) => $output->writeln($line));
        return self::SUCCESS;
    }
}
