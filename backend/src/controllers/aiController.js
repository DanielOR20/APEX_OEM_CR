import { agentOrchestrator } from '../services/agents/agentOrchestrator.js';
import { aiAgentService } from '../services/aiAgentService.js';

export async function listAgents(req, res, next) {
  try {
    const agents = agentOrchestrator.listAgents(req.user.role);
    return res.status(200).json({
      success: true,
      data: {
        total: agents.length,
        agents,
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function executeAgent(req, res, next) {
  try {
    const result = await agentOrchestrator.executeAgent(
      req.params.agentNumber,
      req.user,
      req.body ?? {}
    );
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function runBackgroundCycle(req, res, next) {
  try {
    const result = await agentOrchestrator.runBackgroundCycle(req.user, req.body ?? {});
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getExecutionLogs(req, res, next) {
  try {
    const { agent_number, user_role, status, limit } = req.query ?? {};
    const logs = await agentOrchestrator.listExecutionLogs({
      agent_number,
      user_role,
      status,
      limit,
    });
    return res.status(200).json({
      success: true,
      data: logs,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getAiMetrics(req, res, next) {
  try {
    const { agent_number, user_role, status, days, limit } = req.query ?? {};
    const metrics = await agentOrchestrator.getMetrics({
      agent_number,
      user_role,
      status,
      days,
      limit,
    });
    return res.status(200).json({
      success: true,
      data: metrics,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listSpecializedAgents(_req, res, next) {
  try {
    const agents = aiAgentService.listSpecializedAgents();
    return res.status(200).json({
      success: true,
      data: {
        total: agents.length,
        agents,
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function executeSpecializedAgent(req, res, next) {
  try {
    const result = await aiAgentService.executeSpecializedAgent(req.user, req.body ?? {});
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function assistantChat(req, res, next) {
  try {
    const result = await aiAgentService.handleAssistantChat(req.user, req.body ?? {});
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getAdminDailyReport(req, res, next) {
  try {
    const report = await aiAgentService.getAdminDailyReport(req.user);
    return res.status(200).json({
      success: true,
      data: report,
    });
  } catch (error) {
    return next(error);
  }
}

export async function executeAdminAssistantAction(req, res, next) {
  try {
    const result = await aiAgentService.executeAdminAssistantAction(req.user, req.body ?? {});
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getAiHealth(_req, res, next) {
  try {
    const diag = aiAgentService.getAiHealthDiagnostics();
    return res.status(200).json({
      success: true,
      has_openrouter_key: diag.has_openrouter_key,
      has_gemini_key: diag.has_gemini_key,
      last_error: diag.last_error,
      data: diag,
    });
  } catch (error) {
    return next(error);
  }
}
