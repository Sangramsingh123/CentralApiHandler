const express = require('express');
const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
const cors = require('cors')
app.use(cors({
    origin: true
}));
const PORT = 5000;


app.post('/api/process', (req, res) => {


    const { processId, data, session } = req.body;

    if (processId === 'LOGIN') {
        // Validate data.username / data.password, then issue a real JWT/session token
        const sessionToken = 'your-real-jwt-or-session-token';
        return res.json({
            success: true,
            processId,
            message: 'Login successful',
            sessionToken, // <-- frontend automatically stores this in sessionStorage
        });
    }
})

console.log("hello")


app.listen(PORT, () => {
    console.log(`Server is running on ${PORT}`)
});

