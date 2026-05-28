const mongoose = require('mongoose'); 
mongoose.connect('mongodb+srv://admin:admin@minecraft.rdqncvx.mongodb.net/SheryCraft').then(() => {
  return mongoose.connection.db.collection('servers').updateOne(
    { _id: new mongoose.Types.ObjectId('6a15c1b8cd0a3fc3bb9fd9e6') }, 
    { $set: { status: 'server_online' } }
  );
}).then(() => { 
  console.log('Marked server_online'); 
  process.exit(0); 
});
