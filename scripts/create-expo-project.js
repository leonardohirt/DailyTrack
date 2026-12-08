const https = require('https');
const fs = require('fs');
const path = require('path');

// Read session from expo state
const stateFile = path.join(process.env.USERPROFILE || process.env.HOME, '.expo', 'state.json');
const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
const sessionSecret = state.auth.sessionSecret;

const query = `
  mutation CreateApp {
    createApp(appInput: {
      accountName: "hirt12",
      projectName: "dailytrack"
    }) {
      id
      fullName
    }
  }
`;

const data = JSON.stringify({ query });

const options = {
  hostname: 'api.expo.dev',
  path: '/graphql',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'expo-session': sessionSecret,
    'Content-Length': Buffer.byteLength(data),
  },
};

const req = https.request(options, (res) => {
  let body = '';
  res.on('data', (chunk) => { body += chunk; });
  res.on('end', () => {
    console.log('Status:', res.statusCode);
    try {
      const json = JSON.parse(body);
      console.log(JSON.stringify(json, null, 2));
      if (json.data && json.data.appMutation && json.data.appMutation.createApp) {
        const projectId = json.data.appMutation.createApp.id;
        console.log('\n✅ Project ID:', projectId);
        
        // Update app.json
        const appJsonPath = path.join(__dirname, '..', 'app.json');
        const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
        if (!appJson.expo.extra) appJson.expo.extra = {};
        appJson.expo.extra.eas = { projectId };
        fs.writeFileSync(appJsonPath, JSON.stringify(appJson, null, 2) + '\n');
        console.log('✅ app.json updated with projectId:', projectId);
      }
    } catch (e) {
      console.log('Raw response:', body);
    }
  });
});

req.on('error', (e) => { console.error('Error:', e); });
req.write(data);
req.end();
