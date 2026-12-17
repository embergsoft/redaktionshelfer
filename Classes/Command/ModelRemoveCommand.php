<?php

declare(strict_types=1);

namespace Embergsoft\Redaktionshelfer\Command;

use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputArgument;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;
use Embergsoft\Redaktionshelfer\Service\ModelStorage;

#[AsCommand('redaktionshelfer:model:remove', 'Deletes the AI models from this server (run it before removing the extension)')]
final class ModelRemoveCommand extends Command
{
    public function __construct(private readonly ModelStorage $models)
    {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this->addArgument('model', InputArgument::OPTIONAL, 'text, picture or all', 'all');
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $model = (string)$input->getArgument('model');
        $models = $model === 'all' ? array_keys(ModelStorage::MODELS) : [$model];
        foreach ($models as $name) {
            if (!isset(ModelStorage::MODELS[$name])) {
                $output->writeln('<error>Unknown model: ' . $name . '</error>');
                return self::INVALID;
            }
            $output->writeln($name . ': ' . ($this->models->remove($name) ? 'deleted' : 'not installed'));
        }
        return self::SUCCESS;
    }
}
