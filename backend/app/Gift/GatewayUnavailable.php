<?php

namespace App\Gift;

use RuntimeException;

/** The provider could not be reached or answered something we cannot trust. Message is for logs only. */
class GatewayUnavailable extends RuntimeException {}
