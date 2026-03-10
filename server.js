const process = require('process');
if(process.env.NODE_ENV !== 'production')
{
    require('dotenv').config();
}
const express = require('express');
const path = require('path');
const port = 8000;
const router= require('./routes/route');
const app = express();
const methodOverride = require('method-override');
app.use(methodOverride('_method'));
app.use(express.urlencoded({extended: true}));
app.use(express.json());
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use('/users', router);
app.use((req, res, next)=>{
    return res.status(404).json(({message: `${req.originalUrl} not found!`}));
})
app.use((err, req, res, next)=>{
    console.error(err.stack);
    res.status(500).json({message: `Interval Error ${err.message}`});
})
app.listen(port, ()=>{
    console.log('Server is running !' +port);
})