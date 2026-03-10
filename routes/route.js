/* Frameworks or libraries used */

const process = require('process');

const express = require('express');
const router = express.Router();
const mysql = require('mysql');
const bcrypt = require('bcrypt');
const passport = require('passport');
const flash = require('express-flash');
const methodOverride = require('method-override');
const session = require('express-session');
const {checkAuthenticated, isItAdmin, findUserMiddleware} = require('../utils/passportconfig');
const {checkNotAuthenticated } = require('../utils/passportconfig');
router.use(session({
    secret:process.env.ACCESS_SECRET,
    resave:false,
    saveUninitialized:false
}))

router.use(flash());
router.use(methodOverride('_method'));
router.use(passport.initialize());
router.use(passport.session());
const {initializePassport} = require('../utils/passportconfig');
let pool = mysql.createPool({
    connectionLimit: 10,
    host: process.env.HOST || 'localhost',
    user: process.env.user || 'root',
    password: '',
    database:process.env.database || 'nodejs'
});

const getUserByEmail = async(email) =>{
    return new Promise((resolve, rejected) =>{
        let query = 'SELECT * FROM persons WHERE email = ?';
        pool.query((query), [email], (err, data)=>{
            if(err) return rejected(err);
            return resolve(data[0]);
        })
    })
}
const getUserById = async (id) =>{
    return new Promise((resolve, rejected)=>{
        let query = 'SELECT * FROM persons WHERE PersonID = ?';
        pool.query((query), [id], (err, data)=>{
            if(err) return rejected(err);
            return resolve(data[0]);
        })
    })
}
initializePassport(passport, getUserByEmail, getUserById); 

// ROUTES FOR THE CRUD functionalities

router.get('/register', checkNotAuthenticated, (req, res)=>{
    res.render('register');
})
router.get('/login', checkNotAuthenticated, (req, res)=>{
   res.render('login', {messages: req.flash()});
})

router.get('/:id', checkAuthenticated,  (req, res, next)=>{
    let Id = Number(req.params.id);    
    let query = 'SELECT * FROM persons WHERE PersonID = ?';
    pool.query((query), [Id], (err, data)=>{
        if(err) return next(err);
        if(!data || data.length === 0) return res.status(404).json({message: 'User does not exist in the database!'});
        return res.status(200).json(data);
    })
})
//REGISTER && CREATE USER functionality

router.post('/register', checkNotAuthenticated, async(req, res, next)=>{
    if(!req.body.email || !req.body.password)
    {
        return res.status(400).json({message: 'Please introduce all the fields!'});
    }
    try {
        let genSalt = await bcrypt.genSalt(10);
        let hashedPassword = await bcrypt.hash(req.body.password, genSalt);
        let query = `INSERT INTO persons (email, password, name) VALUES (?, ?, ?)`;
        let values = [req.body.email, hashedPassword, req.body.name|| null];        
        pool.query((query), values, (err, data)=>{
            if(err) return next(err);
            return res.redirect('/users/login?success=true');
        })
    } catch (error) {
        return next(error)
    }
})
router.post('/login', checkNotAuthenticated, passport.authenticate('local', {
    successRedirect:'/users',
    failureRedirect:'/users/login',
    failureFlash:true
}));

router.get('/', checkAuthenticated, (req, res)=>{
    res.render('index.ejs', {name: req.user.name, user:req.user, messages: req.flash()});
})
/* Update functionality for admin user */
router.get('/update/:id', checkAuthenticated, isItAdmin, async(req, res)=>{
    try{
        const userToUpdate = await getUserById(req.params.id);
        if(!userToUpdate) return res.status(404).json({message: 'User not found!'});
        res.render('update.ejs', {user: userToUpdate});
    }catch(err)
    {
        return res.status(500).json({message: 'Error fetching user!'});
    }
})
router.patch('/update/:id', checkAuthenticated, isItAdmin, (req, res, next)=>{
    let Id = parseInt(req.params.id);
    if(isNaN(Id))
    {
        return res.status(400).json({message: 'Invalid Id User provided!'});
    }
    let keys = [];
    let values = [];
    Object.entries(req.body).forEach(([cheie, valoare])=>{
        if(valoare && valoare.trim() !== ""){
        keys.push(`${cheie} = ? `);
        values.push(valoare);
        }
    })
    if(keys.length === 0)
    {
        return res.status(400).json({message: 'Please introduce something!'});
    }
    let query = `UPDATE persons SET ${keys.join(", ")} WHERE PersonID = ?`;
    values.push(Id);
    pool.query(query, values, (err, data)=>{
        if(err) return next(err);
        if(!data || data.length === 0) return res.status(404).json({message: 'User does not exist in the database!'});
        req.flash('success', 'User updated succesfully!');
        return res.redirect('/users');
    })
})
router.delete('/logout', (req, res, next)=>{
    req.logOut((err)=>{
        if(err) return next(err);
        return res.redirect('/users/login');
    })
})
/* DELETE FUNCTIONALITY for admin user */

router.get('/delete/:id', checkAuthenticated, isItAdmin, async(req, res)=>{
    let id = Number(req.params.id);
    try{
        let usertoBeDeleted = await getUserById(id);
        if(!usertoBeDeleted)
        {
            req.flash('error', 'User not found!');
            return res.redirect('/users');
        }
        res.render('delete.ejs', {user: usertoBeDeleted});
    }catch(error)
    {
        return res.status(500).json({message: 'Error fetching user!'});
    }
})
router.delete('/delete/:id', checkAuthenticated, isItAdmin, async(req, res, next)=>{
    let id = Number(req.params.id);
    try{
        let user = await getUserById(id);
        if(!user)
        {
            req.flash('error', 'User not found!');
            return res.redirect('/users');
        }
        if(user.role === 'admin')
        {
            req.flash('error', 'You cannot delete the admin!');
            return res.redirect('/users');
        }
        let query = 'DELETE FROM persons WHERE PersonID = ?';
        pool.query(query, [id], (err, data)=>{
            if(err) return next(err);
            req.flash('success', 'User deleted succesfully!');
            return res.redirect('/users');
        })
    }catch(error)
    {
        return res.status(500).json({message: 'Error fetching user!'});
    }
})

/* SMALL paginated API */
router.get('/:limit/:page', checkAuthenticated, (req, res, next)=>{
    let limit = Number(req.params.limit);
    let page = Number(req.params.page);
    let totalPages = null;
    if(isNaN(limit) || isNaN(page) || limit <=0 || page <=0)
    {
        req.flash('error', 'Invalid parameters!');
        return res.redirect('/users');
    }
    let offset = (page - 1) * limit;
    let query = "SELECT COUNT(*) AS users FROM persons";
    let queryData = "SELECT name, email FROM persons LIMIT ? OFFSET ?";
    pool.query(query, (err, data)=>{
        if(err) return next(err);
        totalPages = Math.ceil(data[0].users / limit);
        pool.query(queryData, [limit, offset], (err, data)=>{
            if(err) return next(err);
            return res.render('users.ejs',{
                totalPages: totalPages,
                users: data,
                limit: limit,
                page: page
            })
        })
    })
})
module.exports = router;