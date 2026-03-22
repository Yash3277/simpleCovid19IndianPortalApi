const express = require('express')
const path = require('path')

const {open} = require('sqlite')
const sqlite3 = require('sqlite3')

const app = express()
const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')

app.use(express.json())

const dbPath = path.join(__dirname, 'covid19IndiaPortal.db')
let db
const initializedBAndServer = async () => {
  try {
    db = await open({
      filename: dbPath,
      driver: sqlite3.Database,
    })
    app.listen(3000, () => {
      console.log('Running server at http://localhost:3000/')
    })
  } catch (e) {
    console.log(`DB Error: ${e.message}`)
    process.exit(1)
  }
}

initializedBAndServer()

app.post('/login/', async (request, response) => {
  const {username, password} = request.body
  const sqlQuery = `SELECT * FROM user WHERE username='${username}';`
  const userData = await db.get(sqlQuery)
  if (userData === undefined) {
    response.status(400).send('Invalid user')
  } else {
    const isValidPassword = await bcrypt.compare(password, userData.password)
    if (isValidPassword === false) {
      response.status(400).send('Invalid password')
    } else {
      const payload = {username}
      const jwtToken = jwt.sign(payload, 'MY_SECRET_TOKEN')
      response.send({jwtToken})
    }
  }
})

const AuthenticationToken = (request, response, next) => {
  let jwtToken
  const authHeader = request.headers['authorization']
  if (authHeader !== undefined) {
    jwtToken = authHeader.split(' ')[1]
  }
  if (jwtToken === undefined) {
    response.status(401).send('Invalid JWT Token')
  } else {
    jwt.verify(jwtToken, 'MY_SECRET_TOKEN', async (error, payload) => {
      if (error) {
        response.status(401).send('Invalid JWT Token')
      } else {
        request.username = payload.username
        next()
      }
    })
  }
}
app.get('/states/', AuthenticationToken, async (request, response) => {
  const sqlQuery = `SELECT * FROM state;`
  const statesList = await db.all(sqlQuery)
  const newStateList = eachstate => {
    return {
      stateId: eachstate.state_id,
      stateName: eachstate.state_name,
      population: eachstate.population,
    }
  }
  response.send(statesList.map(eachstate => newStateList(eachstate)))
})
app.get('/states/:stateId/', AuthenticationToken, async (request, response) => {
  const {stateId} = request.params
  const sqlQuery = `SELECT * FROM state WHERE state_id=${stateId};`
  const statesList = await db.get(sqlQuery)
  response.send({
    stateId: statesList.state_id,
    stateName: statesList.state_name,
    population: statesList.population,
  })
})
app.post('/districts/', AuthenticationToken, async (request, response) => {
  const {districtName, stateId, cases, cured, active, deaths} = request.body
  const sqlQuery = `INSERT INTO district(district_name,state_id,cases,cured,active,deaths) 
      VALUES ('${districtName}',${stateId},${cases},${cured},${active},${deaths});`
  await db.run(sqlQuery)
  response.send('District Successfully Added')
})
app.get(
  '/districts/:districtId/',
  AuthenticationToken,
  async (request, response) => {
    const {districtId} = request.params
    const sqlQuery = `SELECT * FROM district WHERE district_id=${districtId};`
    const districtDetails = await db.get(sqlQuery)
    response.send({
      districtId: districtDetails.district_id,
      districtName: districtDetails.district_name,
      stateId: districtDetails.state_id,
      cases: districtDetails.cases,
      cured: districtDetails.cured,
      active: districtDetails.active,
      deaths: districtDetails.deaths,
    })
  },
)
app.delete(
  '/districts/:districtId/',
  AuthenticationToken,
  async (request, response) => {
    const {districtId} = request.params
    const sqlQuery = `DELETE  FROM district WHERE district_id=${districtId};`
    await db.run(sqlQuery)
    response.send('District Removed')
  },
)
app.put(
  '/districts/:districtId/',
  AuthenticationToken,
  async (request, response) => {
    const {districtId} = request.params
    const {districtName, stateId, cases, cured, active, deaths} = request.body
    const sqlQuery = `UPDATE district SET
   district_name='${districtName}',
   state_id=${stateId},
   cases=${cases},
   cured=${cured},
   active=${active},
   deaths=${deaths}
   WHERE district_id=${districtId};`
    await db.run(sqlQuery)
    response.send('District Details Updated')
  },
)
app.get(
  '/states/:stateId/stats',
  AuthenticationToken,
  async (request, response) => {
    const {stateId} = request.params
    const sqlQuery = `SELECT 
  SUM(cases) as totalCases,
  SUM(cured) as totalCured,
  SUM(active) as totalActive,
  SUM(deaths) as totalDeaths 
  FROM district 
  WHERE state_id=${stateId};`
    const stats = await db.get(sqlQuery)
    response.send(stats)
  },
)
module.exports = app
