// This script generates Firefox version of the extension and packs Chrome and Firefox versions to zip files.
// It can also generate a CRX package when the --crx flag is provided.

const fsp = require('fs').promises;
const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const crx3 = require('crx3');

const buildCrx = process.argv.includes('--crx');

async function copyDir(src, dest) {
    const entries = await fsp.readdir(src, { withFileTypes: true });
    await fsp.mkdir(dest);
    for (let entry of entries) {
        if(entry.name === '.git' || entry.name === '.github' || entry.name === '_metadata' || entry.name === 'node_modules' || entry.name === 'build') continue;
        const srcPath = path.join(src, entry.name);
        const destPath = path.join(dest, entry.name);
        if (entry.isDirectory()) {
            await copyDir(srcPath, destPath);
        } else {
            await fsp.copyFile(srcPath, destPath);
        }
    }
}

if(!fs.existsSync('./build')) {
    fs.mkdirSync('./build');
}

if(fs.existsSync('./build/OldTweetDeckTempChrome')) {
    fs.rmSync('./build/OldTweetDeckTempChrome', { recursive: true });
}
if(fs.existsSync('./build/OldTweetDeckFirefox')) {
    fs.rmSync('./build/OldTweetDeckFirefox', { recursive: true });
}

console.log("Copying...");
copyDir('./', './build/OldTweetDeckFirefox').then(async () => {
    await copyDir('./', './build/OldTweetDeckTempChrome');
    console.log("Copied!");
    console.log("Patching...");

    let manifest = JSON.parse(await fsp.readFile('./build/OldTweetDeckTempChrome/manifest.json', 'utf8'));
    manifest.browser_specific_settings = {
        gecko: {
            id: "oldtweetdeck@dimden.dev",
            strict_min_version: "90.0"
        }
    };
    manifest.manifest_version = 2;
    manifest.host_permissions.push("https://tweetdeck.dimden.dev/*", "https://raw.githubusercontent.com/*");
    delete manifest.declarative_net_request;
    manifest.permissions.push("webRequest", "webRequestBlocking", ...manifest.host_permissions);
    delete manifest.host_permissions;
    for(let content_script of manifest.content_scripts) {
        if(content_script.world === "MAIN") {
            delete content_script.world;
        }
        content_script.js = content_script.js.filter(js => js !== "src/destroyer.js");
    }
    manifest.background = {
        scripts: ["src/background.js"],
    }
    manifest.web_accessible_resources = manifest.web_accessible_resources[0].resources;

    fs.unlinkSync('./build/OldTweetDeckFirefox/pack.js');
    fs.unlinkSync('./build/OldTweetDeckTempChrome/pack.js');
    fs.unlinkSync('./build/OldTweetDeckFirefox/README.md');
    fs.unlinkSync('./build/OldTweetDeckTempChrome/README.md');
    fs.unlinkSync('./build/OldTweetDeckFirefox/package.json');
    fs.unlinkSync('./build/OldTweetDeckTempChrome/package.json');
    fs.unlinkSync('./build/OldTweetDeckFirefox/package-lock.json');
    fs.unlinkSync('./build/OldTweetDeckTempChrome/package-lock.json');
    fs.unlinkSync('./build/OldTweetDeckFirefox/.gitignore');
    fs.unlinkSync('./build/OldTweetDeckTempChrome/.gitignore');
    fs.writeFileSync('./build/OldTweetDeckFirefox/manifest.json', JSON.stringify(manifest, null, 2));

    console.log("Patched!");

    console.log("Zipping Firefox version...");
    try {
        const zip = new AdmZip();
        const outputDir = "./build/OldTweetDeckFirefox.zip";
        zip.addLocalFolder("./build/OldTweetDeckFirefox");
        zip.writeZip(outputDir);
    } catch (e) {
        console.log(`Something went wrong ${e}`);
    }
    console.log("Zipping Chrome version...");
    try {
        const zip = new AdmZip();
        const outputDir = "./build/OldTweetDeckChrome.zip";
        zip.addLocalFolder("./build/OldTweetDeckTempChrome");
        zip.writeZip(outputDir);
    } catch (e) {
        console.log(`Something went wrong ${e}`);
    }
    console.log("Zipped!");

    // Build CRX package if --crx flag is provided
    if (buildCrx) {
        console.log("Building CRX package...");
        const privateKeyPath = process.env.CRX_PRIVATE_KEY_PATH || 'private-key.pem';

        if (!fs.existsSync(privateKeyPath)) {
            console.error(`Error: Private key not found at: ${privateKeyPath}`);
            console.error('Please generate a private key first:');
            console.error('  openssl genrsa 2048 | openssl pkcs8 -topk8 -nocrypt -out private-key.pem');
            process.exit(1);
        }

        try {
            await crx3([path.resolve('./build/OldTweetDeckTempChrome')], {
                keyPath: path.resolve(privateKeyPath),
                crxPath: path.resolve('./build/OldTweetDeck.crx')
            });
            console.log("✓ CRX package created at: build/OldTweetDeck.crx");
        } catch (e) {
            console.error(`Failed to build CRX package: ${e.message}`);
            process.exit(1);
        }
    }

    console.log("Deleting temporary folders...");
    fs.rmSync('./build/OldTweetDeckTempChrome', { recursive: true });
    fs.rmSync('./build/OldTweetDeckFirefox', { recursive: true });
    console.log("Deleted!");
});