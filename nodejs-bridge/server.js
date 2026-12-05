const express = require('express');
const app = express();
const PORT = 3000;

app.get('/', (req, res) => {
    res.json({ 
        success: true, 
        message: 'CTED RFID Server is Running!',
        timestamp: new Date().toISOString()
    });
});

app.listen(PORT, () => {
    console.log('========================================');
    console.log('✅ SERVER IS RUNNING!');
    console.log('========================================');
    console.log('📡 http://localhost:' + PORT);
    console.log('========================================');
});
