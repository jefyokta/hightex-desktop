<?php

// Test-only Laravel host. The runner creates the marker and every writable path.
$fixture = realpath(getenv('HIGHTEX_WORKFLOW_ROOT') ?: '');
$server = realpath(getenv('HIGHTEX_WORKFLOW_SERVER') ?: '');
if (! $fixture || ! $server || ! is_file($fixture.'/workflow-fixture.marker')
    || getenv('APP_ENV') !== 'testing' || getenv('DB_CONNECTION') !== 'sqlite'
    || getenv('DB_DATABASE') !== $fixture.'/database.sqlite') {
    throw new RuntimeException('Missing isolated workflow fixture configuration.');
}
require $server.'/vendor/autoload.php';
$app = require $server.'/bootstrap/app.php';
$app->useEnvironmentPath($fixture);
$app->useStoragePath($fixture.'/storage');

if (PHP_SAPI === 'cli') {
    $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
    foreach ([
        ['migrate', ['--force' => true]],
        ['db:seed', ['--class' => Database\Seeders\RolePermissionSeeder::class, '--force' => true]],
        ['db:seed', ['--class' => Database\Seeders\WorkflowDemoSeeder::class, '--force' => true]],
    ] as [$command, $arguments]) {
        if (Illuminate\Support\Facades\Artisan::call($command, $arguments) !== 0) {
            throw new RuntimeException('Isolated workflow initialization failed: '.$command);
        }
    }
    $document = App\Models\Document::findOrFail(Database\Seeders\WorkflowDemoSeeder::DOCUMENT_ID);
    $submission = null;
    if (getenv('HIGHTEX_WORKFLOW_REVIEW') === '1') {
        $advisor = App\Models\User::where('email', 'workflow-demo.advisor@example.test')->firstOrFail();
        $submission = app(App\Service\SubmissionService::class)->create($document, $advisor->id);
    }
    echo json_encode([
        'documentId' => $document->id,
        'submissionId' => $submission?->id,
        'category' => $document->categoryData->toArray(),
        'actors' => App\Models\User::where('email', 'like', 'workflow-demo.%@example.test')
            ->get(['id', 'email', 'identity_number'])->makeHidden(['picture', 'degrees', 'roles'])->toArray(),
    ], JSON_THROW_ON_ERROR);
} else {
    if (getenv('HIGHTEX_WORKFLOW_REVIEW') === '1') {
        $app->make(Illuminate\Contracts\Http\Kernel::class)->bootstrap();
        // Browser fixture must exercise CSRF, which Laravel bypasses in testing.
        // DB/env/storage isolation was checked above and remains unchanged.
        $app->instance('env', 'local');
        Illuminate\Support\Facades\View::addLocation($fixture.'/views');
        $app->bind(App\Http\Middleware\HandleInertiaRequests::class, fn () => new class extends App\Http\Middleware\HandleInertiaRequests {
            protected $rootView = 'workflow-fixture';
        });
        Illuminate\Support\Facades\Route::middleware('web')->get('/__workflow/session', fn () => response()->json(['csrf' => csrf_token()]));
    }
    $app->handleRequest(Illuminate\Http\Request::capture());
}
