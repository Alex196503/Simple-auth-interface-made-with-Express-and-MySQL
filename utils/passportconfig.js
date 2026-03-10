const localStrategy = require('passport-local').Strategy;
const passport = require ('passport');
const bcrypt = require('bcrypt');
async function initializePassport(passport, getUserByEmail, getUserById)
{
    const authentificateUser = async (email, password, done) =>{
        
        const user = await getUserByEmail(email);
        if(user === null)
        {
            return done(null, false, {message: 'No user with that email!'});
        }
        try{
            if(await bcrypt.compare(password, user.password))
            {
                return done(null, user);
            }
            else{
                return done(null, false, {message: 'Passwords do not match!'});
            }
        }catch(err)
        {
            return done(err);
        }
    }
    passport.use(new localStrategy({usernameField: 'email', passwordField: 'password'}, authentificateUser));
    passport.serializeUser((user, done)=> done(null, user.PersonID));
    passport.deserializeUser(async(id, done)=>{
        try{
            let user = await getUserById(id);
            if(!user)
            {
                return done(new Error("User not found!"), null);
            }
            done(null, user);
        }catch(Err){
            done(Err, null);
        }
    })
}
const checkAuthenticated = (req, res, next)=>{
    if(req.isAuthenticated()) return next();
    return res.redirect('/users/login');
}
const checkNotAuthenticated = (req, res, next)=>{
    if(req.isAuthenticated()) {return res.redirect('/users')};
    return next();
}
const isItAdmin = (req, res, next)=>{
    if(req.isAuthenticated() && req.user.role === 'admin') return next();
    else{
        req.flash('error', 'You are not allowed there!');
        return res.redirect('/users');
    }
}
module.exports = {initializePassport, checkAuthenticated, checkNotAuthenticated, isItAdmin};