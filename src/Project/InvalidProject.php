<?php

declare(strict_types=1);

namespace App\Project;

/** The submitted project cannot be stored. The message is safe to show to the visitor. */
final class InvalidProject extends \DomainException
{
}
