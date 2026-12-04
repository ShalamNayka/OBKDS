/**
 * Remotion settings for rendering the "How OBKDS works" explainer video.
 *
 *   npx remotion studio                 # preview / edit in the browser
 *   npm run video:render                # -> public/video/obkds-explainer.mp4 (1920x1080, 30 fps)
 */
import path from 'node:path';
import { Config } from '@remotion/cli/config';
import { enableTailwind } from '@remotion/tailwind';

Config.setEntryPoint('./src/video/index.ts');
Config.setVideoImageFormat('jpeg');
Config.setCodec('h264');
Config.setCrf(27); // ~12 MB for 110 s - good quality for the web
Config.setOverwriteOutput(true);

Config.overrideWebpackConfig((current) => {
  const config = enableTailwind(current); // same Tailwind setup as the app
  return {
    ...config,
    resolve: {
      ...config.resolve,
      // same "@/..." import alias as vite.config.ts
      alias: { ...(config.resolve?.alias ?? {}), '@': path.join(process.cwd(), 'src') },
    },
  };
});
