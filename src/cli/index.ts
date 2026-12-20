import cac from 'cac';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { readFileSync, existsSync } from 'fs';

function findPackageVersion(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 5; i++) {
    const pkgPath = join(dir, 'package.json');
    if (existsSync(pkgPath)) {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
      if (pkg.name === 'clearify' || pkg.name === '@marlinjai/clearify') return pkg.version;
    }
    dir = dirname(dir);
  }
  return '0.0.0';
}

const version = findPackageVersion();

const cli = cac('clearify');

cli
  .command('dev', 'Start development server')
  .option('--port <port>', 'Port to listen on')
  .option('--host', 'Expose to network')
  .action(async (options: { port?: number; host?: boolean }) => {
    const { createServer } = await import('../node/index.js');
    const server = await createServer({
      port: options.port,
      host: options.host,
    });
    await server.listen();
    console.log(`\n  Clearify dev server running at:\n`);
    server.printUrls();
    console.log();
  });

cli
  .command('build', 'Build static documentation site')
  .option('--internal', 'Internal build: include draft sections, write to internal.outDir, noindex, no sitemap. Serve it behind a sign-in')
  .action(async (options: { internal?: boolean }) => {
    const { build } = await import('../node/index.js');
    try {
      await build({ internal: options.internal });
    } catch (err) {
      // A failed build (a required hub source that cannot be used, a missing
      // OpenAPI spec, ...) exits non-zero with the reason, so CI stops.
      console.error(`\n  Build failed: ${err instanceof Error ? err.message : err}\n`);
      process.exitCode = 1;
    }
  });

cli
  .command('init', 'Scaffold a docs folder and optionally register with a hub')
  .option('--no-internal', 'Skip creating the internal docs section')
  .option('--no-claude-rules', 'Skip creating .claude/rules/clearify-docs.md')
  .option('--hub', 'Register this project with a documentation hub')
  .option(
    '--hub-token <pat>',
    'GitHub PAT to use instead of OAuth device flow (for environments without CLEARIFY_GITHUB_CLIENT_ID set)',
  )
  .option(
    '--secret-mode <mode>',
    'How to provision HUB_DISPATCH_TOKEN: prompt (interactive, default), auto (encrypt + PUT via Secrets API), manual (print UI instructions), skip (leave it to Terraform)',
    { default: 'prompt' },
  )
  .option(
    '--secret-pat <pat>',
    'PAT value to store as HUB_DISPATCH_TOKEN. Visible in `ps`; prefer --secret-mode=prompt for hidden input',
  )
  .option('--rotate-secret', 'Overwrite HUB_DISPATCH_TOKEN even if it already exists on the sub-repo')
  .action(
    async (options: {
      // cac turns --no-internal into internal: false, and --no-claude-rules into claudeRules: false.
      internal?: boolean;
      claudeRules?: boolean;
      hub?: boolean;
      hubToken?: string;
      secretMode?: 'prompt' | 'auto' | 'manual' | 'skip';
      secretPat?: string;
      rotateSecret?: boolean;
    }) => {
      const { init } = await import('../node/index.js');
      await init({
        noInternal: options.internal === false,
        noClaudeRules: options.claudeRules === false,
        hub: options.hub,
        hubToken: options.hubToken,
        secretMode: options.secretMode,
        secretPat: options.secretPat,
        rotateSecret: options.rotateSecret,
      });
    },
  );

cli
  .command('check', 'Check for broken internal links and frontmatter issues')
  .option('--frontmatter', 'Only run frontmatter validation (skip broken link detection)')
  .option('--built [dir]', 'Check the links and anchors of the built site (run after `clearify build`; default: the configured outDir)')
  .option('--public', 'Check the built output: every page comes from a public section (run after `clearify build`)')
  .option('--deny-file <path>', 'With --public: fail when any built file contains a term from this list (one `category:term` per line)')
  .action(async (options: { frontmatter?: boolean; public?: boolean; denyFile?: string; built?: boolean | string | number }) => {
    if (options.built !== undefined && options.built !== false) {
      if (options.public || options.frontmatter || options.denyFile) {
        console.error('\n  --built runs on its own: run `clearify check --public` and `clearify check --frontmatter` separately.\n');
        process.exitCode = 1;
        return;
      }
      const { checkBuilt } = await import('../node/check.js');
      // cac reads `--built 2024` as a number; an empty value means the outDir.
      const dir = options.built === true || options.built === '' ? undefined : String(options.built);
      try {
        await checkBuilt(dir);
      } catch (err) {
        console.error(`\n  Check failed: ${err instanceof Error ? err.message : err}\n`);
        process.exitCode = 1;
      }
      return;
    }
    if (options.public) {
      const { checkPublic } = await import('../node/check-public.js');
      try {
        await checkPublic({ denyFile: options.denyFile });
      } catch (err) {
        console.error(`\n  Check failed: ${err instanceof Error ? err.message : err}\n`);
        process.exitCode = 1;
      }
      return;
    }
    if (options.denyFile) {
      console.error('\n  --deny-file needs --public: it scans the built output.\n');
      process.exitCode = 1;
      return;
    }
    const { checkLinks } = await import('../node/check.js');
    await checkLinks({ frontmatterOnly: options.frontmatter });
  });

cli
  .command('openapi:generate', 'Generate OpenAPI spec from NestJS app')
  .option('--module <path>', 'Path to NestJS app module', { default: './src/app.module.ts' })
  .option('--output <path>', 'Output path for spec file', { default: './docs/openapi.json' })
  .option('--title <title>', 'API documentation title')
  .option('--description <desc>', 'API documentation description')
  // Not --version: that prints Clearify's own version.
  .option('--api-version <version>', 'API version written to info.version', { default: '1.0.0' })
  .action(async (options: { module?: string; output?: string; title?: string; description?: string; apiVersion?: string }) => {
    const { generateSpec } = await import('../presets/nestjs.js');
    try {
      await generateSpec({
        appModule: options.module,
        output: options.output,
        title: options.title,
        description: options.description,
        version: options.apiVersion,
      });
    } catch (err) {
      console.error(`\n  OpenAPI generation failed: ${err instanceof Error ? err.message : err}\n`);
      process.exitCode = 1;
    }
  });

cli.help();
cli.version(version);
cli.parse();
