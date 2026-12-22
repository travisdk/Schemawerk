// Copyright (c) 2026 Henrik Juhl. All rights reserved.
namespace Club.Domain.Primitives;

public class Result : IOutcome<Result>
{
    public bool IsSuccess { get; }
}

public interface IOutcome<out TSelf>
{
}

public sealed record Error(string Code);
