import axios from 'axios';

async function main() {
  const url = 'http://localhost:4000/api/servers/srv-f7101ffd/resource-packs/import-url';
  // Use any server id from the logs, like srv-e43520ae
  const serverId = 'srv-e43520ae';
  
  try {
    const res = await axios.post(`http://localhost:4000/api/servers/${serverId}/resource-packs/import-url`, {
      url: 'https://modrinth.com/project/town', // dummy
      name: 'Town',
      projectId: 'town',
      provider: 'modrinth'
    }, {
      headers: {
        // Need to simulate admin somehow? Actually it requiresAuth. I'll test the resolution logic in a script.
      }
    });
    console.log(res.data);
  } catch (err: any) {
    console.error(err.message);
  }
}
main();
